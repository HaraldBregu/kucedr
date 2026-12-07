const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const CW = 86;
const CH = 120;
const GAP = 99;
const TOP = 140;

const board = document.getElementById('board');
const stats = document.getElementById('stats');
const msg = document.getElementById('msg');
const drawButton = document.getElementById('draw');

let piles = [];
let past = [];
let moves = 0;
let wins = 0;
let draw = 1;
let drag = null;
let glow = -1;

const red = (card) => card.s === 1 || card.s === 2;
const last = (p) => piles[p][piles[p].length - 1];

function fits(card, p) {
	const under = last(p);
	if (p >= 2 && p <= 5) return under ? under.s === card.s && under.r === card.r - 1 : card.r === 1;
	if (p >= 6) return under ? under.up && red(under) !== red(card) && under.r === card.r + 1 : card.r === 13;
	return false;
}

function deal() {
	const deck = [];
	for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) deck.push({ s, r, up: false });
	for (let i = deck.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[deck[i], deck[j]] = [deck[j], deck[i]];
	}
	piles = Array.from({ length: 13 }, () => []);
	for (let t = 0; t < 7; t++) for (let j = 0; j <= t; j++) piles[6 + t].push({ ...deck.pop(), up: j === t });
	piles[0] = deck;
	past = [];
	moves = 0;
	msg.hidden = true;
	render();
}

function save() {
	past.push(JSON.stringify([piles, moves]));
}

function undo() {
	if (!past.length) return;
	[piles, moves] = JSON.parse(past.pop());
	window.sfx('tap');
	msg.hidden = true;
	render();
}

function flip() {
	if (!piles[0].length && !piles[1].length) return;
	save();
	if (piles[0].length) piles[1].push(...piles[0].splice(-draw).reverse().map((card) => ({ ...card, up: true })));
	else piles[0] = piles[1].splice(0).reverse().map((card) => ({ ...card, up: false }));
	moves++;
	window.sfx('move');
	render();
}

function move(from, i, to) {
	const card = piles[from][i];
	if (from === to || !card?.up || !fits(card, to) || ((from < 6 || to < 6) && i !== piles[from].length - 1)) return false;
	save();
	piles[to].push(...piles[from].splice(i));
	if (from >= 6 && piles[from].length) last(from).up = true;
	moves++;
	if (to <= 5) glow = to;
	if (piles.slice(2, 6).every((pile) => pile.length === 13)) {
		wins++;
		window.store.set('wins', wins);
		window.sfx('win');
		msg.textContent = `You won in ${moves} moves`;
		msg.hidden = false;
	} else window.sfx(to <= 5 ? 'ok' : 'place');
	render();
	return true;
}

function auto(p, i) {
	const empty = (to) => to >= 6 && !piles[to].length;
	[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
		.filter((to) => !(p >= 2 && p <= 5 && to <= 5) && !(p >= 6 && i === 0 && empty(to)))
		.sort((a, b) => empty(a) - empty(b))
		.some((to) => move(p, i, to)) || window.sfx('error');
}

function toggle() {
	draw = draw === 1 ? 3 : 1;
	window.store.set('draw', draw);
	render();
}

function pos(p, i) {
	if (p === 0) return [0, 0];
	if (p === 1) return [GAP + Math.max(0, i - piles[1].length + draw) * 20, 0];
	if (p <= 5) return [(p + 1) * GAP, 0];
	const down = piles[p].filter((card) => !card.up).length;
	const step = Math.min(28, (board.clientHeight - TOP - CH - down * 8) / Math.max(1, piles[p].length - down - 1));
	return [(p - 6) * GAP, TOP + Math.min(i, down) * 8 + Math.max(0, i - down) * step];
}

function place(el, className, p, i) {
	const [x, y] = pos(p, i);
	el.className = className;
	el.dataset.p = p;
	el.dataset.i = i;
	el.style.left = `${x}px`;
	el.style.top = `${y}px`;
	board.append(el);
}

function render() {
	board.replaceChildren();
	piles.forEach((pile, p) => {
		if (p !== 1) place(document.createElement('div'), 'slot', p, 0);
		pile.forEach((card, i) => {
			const el = document.createElement('div');
			if (card.up) el.innerHTML = `<span>${RANKS[card.r]}${SUITS[card.s]}</span><b>${SUITS[card.s]}</b>`;
			place(el, card.up ? `card up${red(card) ? ' red' : ''}${p === glow && i === pile.length - 1 ? ' glow' : ''}` : 'card', p, i);
		});
	});
	glow = -1;
	stats.textContent = `${moves} moves · ${wins} wins`;
	drawButton.textContent = `Draw ${draw}`;
}

board.addEventListener('pointerdown', (e) => {
	const el = e.target.closest('[data-p]');
	if (!el) return;
	const p = +el.dataset.p;
	const i = +el.dataset.i;
	if (p === 0) return flip();
	if (!piles[p][i]?.up || (p < 6 && i !== piles[p].length - 1)) return;
	const els = [...board.querySelectorAll(`.card[data-p="${p}"]`)].filter((card) => +card.dataset.i >= i);
	drag = { p, i, els, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false };
	board.setPointerCapture(e.pointerId);
});

board.addEventListener('pointermove', (e) => {
	if (!drag) return;
	drag.dx = e.clientX - drag.x;
	drag.dy = e.clientY - drag.y;
	if (!drag.moved && Math.hypot(drag.dx, drag.dy) < 4) return;
	drag.moved = true;
	drag.els.forEach((el) => {
		el.classList.add('drag');
		el.style.transform = `translate(${drag.dx}px, ${drag.dy}px)`;
	});
});

board.addEventListener('pointerup', () => {
	if (!drag) return;
	const { p, i, dx, dy, moved, els } = drag;
	drag = null;
	if (!moved) return auto(p, i);
	const [x, y] = pos(p, i);
	const col = Math.floor((x + dx + CW / 2) / GAP);
	const to = y + dy + CH / 2 < TOP ? (col >= 3 ? col - 1 : -1) : 6 + col;
	if (col >= 0 && col <= 6 && to >= 0 && move(p, i, to)) return;
	if (to !== p) window.sfx('error');
	els.forEach((el) => {
		el.classList.add('back');
		el.style.transform = '';
	});
	setTimeout(render, 180);
});

board.addEventListener('pointercancel', () => {
	drag = null;
	render();
});

document.getElementById('draw').addEventListener('click', toggle);
document.getElementById('undo').addEventListener('click', undo);
document.getElementById('new').addEventListener('click', deal);

document.addEventListener('keydown', (e) => {
	if (e.key === ' ') {
		e.preventDefault();
		flip();
	} else if (e.key === 'z' || e.key === 'u') undo();
	else if (e.key === 'n') deal();
	else if (e.key === 'd') toggle();
});

deal();
Promise.all([window.store.get('draw'), window.store.get('wins')]).then(([d, w]) => {
	draw = d === 3 ? 3 : 1;
	wins = w || 0;
	render();
});
