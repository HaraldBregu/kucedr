const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const CORNERS = [0, 7, 56, 63];
const NEAR_CORNERS = [1, 8, 9, 6, 14, 15, 48, 49, 57, 54, 55, 62];
const $ = (id) => document.getElementById(id);
const boardEl = $('board');

let board, turn, cursor = 27, last = -1, flipped = [], pending;
let record = { win: 0, loss: 0, draw: 0 };
const els = [];

function flips(b, i, p) {
	if (b[i]) return [];
	const r = Math.floor(i / 8), c = i % 8, out = [];
	for (const [dr, dc] of DIRS) {
		const line = [];
		let nr = r + dr, nc = c + dc;
		while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr * 8 + nc] === -p) {
			line.push(nr * 8 + nc);
			nr += dr;
			nc += dc;
		}
		if (line.length && nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr * 8 + nc] === p) out.push(...line);
	}
	return out;
}

function moves(p) {
	return board.map((_, i) => i).filter((i) => flips(board, i, p).length);
}

function pick() {
	let best, bestScore = -Infinity;
	for (const i of moves(-1)) {
		const score = flips(board, i, -1).length + (CORNERS.includes(i) ? 100 : 0) - (NEAR_CORNERS.includes(i) ? 20 : 0) + Math.random();
		if (score > bestScore) [best, bestScore] = [i, score];
	}
	return best;
}

function count(p) {
	return board.filter((v) => v === p).length;
}

function play(i, p) {
	flipped = flips(board, i, p);
	flipped.forEach((j) => (board[j] = p));
	board[i] = p;
	last = i;
	window.sfx(p === 1 ? 'place' : 'move');
	window.sfx('pop', flipped.length);
	els.forEach((el) => {
		el.classList.remove('last');
		el.firstChild.classList.remove('flip');
	});
	void boardEl.offsetWidth;
}

function end() {
	const you = count(1), cpu = count(-1);
	const result = you > cpu ? 'win' : you < cpu ? 'loss' : 'draw';
	record[result]++;
	window.sfx({ win: 'win', loss: 'lose', draw: 'ok' }[result]);
	window.store.set('record', record);
	return { win: `You win ${you}–${cpu}`, loss: `Computer wins ${cpu}–${you}`, draw: `Draw ${you}–${cpu}` }[result];
}

function advance(next) {
	let status = next === 1 ? 'Your move' : 'Computer is thinking…';
	if (moves(next).length) turn = next;
	else if (moves(-next).length) {
		turn = -next;
		status = next === 1 ? 'No move for you, pass' : 'Computer passes, your move';
	} else {
		turn = 0;
		status = end();
	}
	$('status').textContent = status;
	draw();
	if (turn === -1)
		pending = setTimeout(() => {
			play(pick(), -1);
			advance(1);
		}, next === 1 ? 1200 : 500);
}

function place(i) {
	if (turn !== 1) return;
	if (!flips(board, i, 1).length) return window.sfx('error');
	play(i, 1);
	advance(-1);
}

function draw() {
	const hints = turn === 1 ? moves(1) : [];
	board.forEach((v, i) => {
		const el = els[i];
		el.className = 'cell';
		if (hints.includes(i)) el.classList.add('hint');
		if (i === cursor) el.classList.add('cursor');
		if (i === last) el.classList.add('last');
		el.firstChild.className = v === 1 ? 'disc dark' : v === -1 ? 'disc light' : '';
		if (flipped.includes(i)) el.firstChild.classList.add('flip');
	});
	$('you').textContent = count(1);
	$('cpu').textContent = count(-1);
	$('record').textContent = `${record.win} won · ${record.loss} lost · ${record.draw} drawn`;
}

function newGame() {
	clearTimeout(pending);
	board = Array(64).fill(0);
	board[27] = board[36] = -1;
	board[28] = board[35] = 1;
	last = -1;
	flipped = [];
	advance(1);
}

for (let i = 0; i < 64; i++) {
	const el = document.createElement('div');
	el.append(document.createElement('i'));
	el.addEventListener('click', () => place(i));
	boardEl.append(el);
	els.push(el);
}

boardEl.addEventListener('pointerdown', () => boardEl.classList.remove('kb'));
document.addEventListener('keydown', (e) => {
	const steps = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 };
	if (e.key in steps) {
		const next = cursor + steps[e.key];
		const sameRow = Math.abs(steps[e.key]) !== 1 || Math.floor(next / 8) === Math.floor(cursor / 8);
		if (next >= 0 && next < 64 && sameRow) cursor = next;
		boardEl.classList.add('kb');
		draw();
	} else if (e.key === ' ' || e.key === 'Enter') place(cursor);
	else if (e.key === 'n' || e.key === 'N') newGame();
	else return;
	e.preventDefault();
});

$('new').addEventListener('click', newGame);
$('close').addEventListener('click', () => window.win?.close());

window.store.get('record').then((value) => {
	if (value) record = value;
	draw();
});
newGame();
