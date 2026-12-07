const TARGET = 2048;
const COLORS = ['#2a2a2e', '#3a3a40', '#f0915a', '#ee7a52', '#e5604a', '#d9473f', '#a9a2ff', '#8f88e6', '#7a6fe0', '#8fd9b6', '#5fc79a', '#ffd56b'];
const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const tilesEl = $('tiles');

let tiles, score, best = 0, won, over;

function at(r, c) {
	return tiles.find((t) => t.r === r && t.c === c);
}

function spawn() {
	const free = [];
	for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!at(r, c)) free.push([r, c]);
	const [r, c] = free[Math.floor(Math.random() * free.length)];
	const el = document.createElement('div');
	el.className = 'tile new';
	tilesEl.append(el);
	tiles.push({ v: Math.random() < 0.9 ? 2 : 4, r, c, el });
}

function canMove() {
	if (tiles.length < 16) return true;
	return tiles.some((t) => [at(t.r + 1, t.c), at(t.r, t.c + 1)].some((n) => n && n.v === t.v));
}

function paint(t) {
	const step = Math.log2(t.v) - 1;
	t.el.style.setProperty('--r', t.r);
	t.el.style.setProperty('--c', t.c);
	t.el.style.background = COLORS[Math.min(step, COLORS.length - 1)];
	t.el.style.color = step >= 9 ? '#0a0a0b' : step <= 1 ? '#e6e6ea' : '#fff';
	t.el.classList.toggle('big', t.v >= 1000);
	t.el.classList.toggle('huge', t.v >= 10000);
	t.el.textContent = t.v;
}

function show(message, action) {
	$('message').textContent = message;
	$('again').textContent = action;
	$('overlay').hidden = false;
}

function move(dr, dc) {
	if (over || !$('overlay').hidden) return;
	const order = [0, 1, 2, 3];
	const rowsOrder = dr === 1 ? [...order].reverse() : order;
	const colsOrder = dc === 1 ? [...order].reverse() : order;
	const merged = new Set();
	let moved = false;
	for (const r of rowsOrder)
		for (const c of colsOrder) {
			const t = at(r, c);
			if (!t) continue;
			let nr = r, nc = c;
			while (nr + dr >= 0 && nr + dr < 4 && nc + dc >= 0 && nc + dc < 4 && !at(nr + dr, nc + dc)) {
				nr += dr;
				nc += dc;
			}
			const next = at(nr + dr, nc + dc);
			if (next && next.v === t.v && !merged.has(next)) {
				next.v *= 2;
				score += next.v;
				merged.add(next);
				tiles = tiles.filter((x) => x !== t);
				t.r = next.r;
				t.c = next.c;
				t.el.classList.add('gone');
				paint(t);
				setTimeout(() => t.el.remove(), 110);
				moved = true;
			} else if (nr !== r || nc !== c) {
				t.r = nr;
				t.c = nc;
				moved = true;
			}
		}
	if (!moved) return window.sfx('error');
	tiles.forEach((t) => t.el.classList.remove('new', 'pop'));
	merged.forEach((t) => {
		void t.el.offsetWidth;
		t.el.classList.add('pop');
	});
	if (merged.size) window.sfx('pop', Math.log2(Math.max(...[...merged].map((t) => t.v))) - 1);
	else window.sfx('move');
	spawn();
	render();
	if (score > best) {
		best = score;
		window.store.set('best', best);
	}
	if (!won && tiles.some((t) => t.v >= TARGET)) {
		won = true;
		window.sfx('win');
		show(`You reached ${TARGET}`, 'Keep going');
	} else if (!canMove()) {
		over = true;
		window.sfx('lose');
		show('No moves left', 'Try again');
	}
}

function render() {
	tiles.forEach(paint);
	$('score').textContent = score;
	$('best').textContent = best;
}

function newGame() {
	tilesEl.replaceChildren();
	tiles = [];
	score = 0;
	won = over = false;
	$('overlay').hidden = true;
	spawn();
	spawn();
	render();
}

const KEYS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1] };
document.addEventListener('keydown', (e) => {
	const dir = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
	if (!dir) return;
	e.preventDefault();
	move(...dir);
});

let swipe = null;
boardEl.addEventListener('pointerdown', (e) => (swipe = [e.clientX, e.clientY]));
window.addEventListener('pointerup', (e) => {
	if (!swipe) return;
	const dx = e.clientX - swipe[0], dy = e.clientY - swipe[1];
	swipe = null;
	if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
	if (Math.abs(dx) > Math.abs(dy)) move(0, Math.sign(dx));
	else move(Math.sign(dy), 0);
});

boardEl.prepend(...Array.from({ length: 16 }, () => Object.assign(document.createElement('div'), { className: 'slot' })));
$('again').addEventListener('click', () => (over ? newGame() : ($('overlay').hidden = true)));
$('new').addEventListener('click', newGame);
$('close').addEventListener('click', () => window.win?.close());

window.store.get('best').then((value) => {
	best = Math.max(best, value ?? 0);
	render();
});
newGame();
