'use strict';

const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const STORE = 'xo-game-v1';
const $ = (id) => document.getElementById(id);

let board = Array(9).fill('');
let level = 'medium';
let playerTurn = true;
let over = false;
let botTimer = null;
let audio = null;
let data = { win: 0, loss: 0, draw: 0, muted: false };

try {
  const saved = JSON.parse(localStorage.getItem(STORE)) || {};
  for (const key of ['win', 'loss', 'draw']) {
    if (Number.isInteger(saved[key]) && saved[key] >= 0) data[key] = saved[key];
  }
  data.muted = saved.muted === true;
} catch (e) { /* storage unavailable or damaged: start from zero */ }

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) { /* play without saving */ }
}

function render() {
  for (const key of ['win', 'loss', 'draw']) $('score-' + key).textContent = data[key];
  $('mute').textContent = data.muted ? 'Sound off' : 'Sound on';
  $('mute').setAttribute('aria-pressed', data.muted);
}

/* Sound: short tones made with the Web Audio API, so no audio files are needed */
function play(name) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (data.muted || !Ctx) return;
  audio = audio || new Ctx();
  if (audio.state === 'suspended') audio.resume();
  const notes = {
    click: [440], x: [660], o: [330],
    win: [523, 659, 784, 1047], loss: [392, 311, 247, 196], draw: [350, 350]
  }[name];
  notes.forEach((freq, i) => {
    const start = audio.currentTime + i * 0.13;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = name === 'loss' ? 'sawtooth' : 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + 0.2);
  });
}

/* Rules and AI */
function winningLine(b) {
  return LINES.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d]);
}
const emptyCells = (b) => b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
const randomFrom = (list) => list[Math.floor(Math.random() * list.length)];

// Score from the BOT's point of view. Faster wins and slower losses score better.
function minimax(b, botToMove, depth) {
  const line = winningLine(b);
  if (line) return b[line[0]] === 'O' ? 10 - depth : depth - 10;
  const free = emptyCells(b);
  if (!free.length) return 0;
  const scores = free.map((i) => {
    b[i] = botToMove ? 'O' : 'X';
    const score = minimax(b, !botToMove, depth + 1);
    b[i] = '';
    return score;
  });
  return botToMove ? Math.max(...scores) : Math.min(...scores);
}

function bestMove() {
  let best = -Infinity;
  let moves = [];
  for (const i of emptyCells(board)) {
    board[i] = 'O';
    const score = minimax(board, false, 1);
    board[i] = '';
    if (score > best) { best = score; moves = [i]; }
    else if (score === best) moves.push(i);
  }
  return randomFrom(moves);
}

function chooseMove() {
  // Medium makes a random move about one time in four
  if (level === 'easy' || (level === 'medium' && Math.random() < 0.25)) {
    return randomFrom(emptyCells(board));
  }
  return bestMove();
}

/* Game flow */
const SYMBOLS = {
  X: '<svg class="x" viewBox="0 0 100 100"><path pathLength="1" d="M15 15 85 85"/><path pathLength="1" d="M85 15 15 85"/></svg>',
  O: '<svg class="o" viewBox="0 0 100 100"><circle pathLength="1" cx="50" cy="50" r="37"/></svg>'
};

const cells = Array.from({ length: 9 }, (_, i) => {
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.className = 'cell';
  cell.addEventListener('click', () => {
    if (over || !playerTurn || board[i]) return;
    place(i, 'X');
  });
  $('board').appendChild(cell);
  return cell;
});

function label(i) {
  const where = `Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}`;
  cells[i].setAttribute('aria-label', `${where}: ${board[i] || 'empty'}`);
  cells[i].setAttribute('aria-disabled', Boolean(board[i]) || over || !playerTurn);
}

function setTurn(isPlayer) {
  playerTurn = isPlayer;
  $('status').textContent = isPlayer ? 'Your turn (X)' : 'BOT is thinking (O)';
  cells.forEach((_, i) => label(i));
}

function place(i, mark) {
  board[i] = mark;
  cells[i].innerHTML = SYMBOLS[mark];
  play(mark.toLowerCase());
  const line = winningLine(board);
  if (line) return finish(mark === 'X' ? 'win' : 'loss', line);
  if (!emptyCells(board).length) return finish('draw');
  setTurn(mark === 'O');
  if (mark === 'X') botTimer = setTimeout(() => place(chooseMove(), 'O'), 500);
}

function finish(result, line) {
  over = true;
  data[result]++;
  save();
  render();
  cells.forEach((_, i) => label(i));
  $('status').textContent = { win: 'You win!', loss: 'BOT wins', draw: 'It’s a draw' }[result];
  $('game').classList.add({ win: 'won', loss: 'lost', draw: 'draw' }[result]);
  $('again').hidden = false;
  if (line) drawLine(line, result);
  if (result === 'win') celebrate();
  botTimer = setTimeout(() => play(result), 250);
}

function drawLine([first, , last], result) {
  const point = (i) => [50 + (i % 3) * 100, 50 + Math.floor(i / 3) * 100];
  const [x1, y1] = point(first);
  const [x2, y2] = point(last);
  const el = $('win-line');
  Object.entries({ x1, y1, x2, y2 }).forEach(([k, v]) => el.setAttribute(k, v));
  el.style.setProperty('--glow', result === 'win' ? '#29d3ff' : '#ff4f8b');
  el.classList.add('show');
}

function celebrate() {
  for (let n = 0; n < 40; n++) {
    const bit = document.createElement('i');
    const angle = Math.random() * Math.PI * 2;
    const distance = 90 + Math.random() * 150;
    bit.style.background = n % 2 ? '#29d3ff' : '#b25cff';
    bit.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    bit.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
    $('burst').appendChild(bit);
  }
}

function newRound() {
  clearTimeout(botTimer);
  board = Array(9).fill('');
  over = false;
  cells.forEach((cell) => { cell.innerHTML = ''; });
  $('win-line').classList.remove('show');
  $('burst').innerHTML = '';
  $('game').classList.remove('won', 'lost', 'draw');
  $('again').hidden = true;
  setTurn(true);
}

function showScreen(name) {
  $('menu').hidden = name !== 'menu';
  $('game').hidden = name !== 'game';
}

$('start').addEventListener('click', () => {
  level = document.querySelector('input[name="level"]:checked').value;
  play('click');
  showScreen('game');
  newRound();
});
$('restart').addEventListener('click', () => { play('click'); newRound(); });
$('again').addEventListener('click', () => { play('click'); newRound(); });
$('back').addEventListener('click', () => {
  play('click');
  newRound();
  showScreen('menu');
});
$('reset').addEventListener('click', () => {
  Object.assign(data, { win: 0, loss: 0, draw: 0 });
  save();
  render();
  play('click');
});
$('mute').addEventListener('click', () => {
  data.muted = !data.muted;
  save();
  render();
  play('click');
});

render();
