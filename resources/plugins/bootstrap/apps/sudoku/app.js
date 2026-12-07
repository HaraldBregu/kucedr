const HOLES = { easy: 38, medium: 48, hard: 56 };
const PEERS = Array.from({ length: 81 }, (_, i) => {
	const r = Math.floor(i / 9), c = i % 9, br = r - (r % 3), bc = c - (c % 3), out = new Set();
	for (let k = 0; k < 9; k++) out.add(r * 9 + k).add(k * 9 + c).add((br + Math.floor(k / 3)) * 9 + bc + (k % 3));
	out.delete(i);
	return [...out];
});
const UNITS = Array.from({ length: 27 }, (_, u) =>
	Array.from({ length: 9 }, (_, k) => {
		if (u < 9) return u * 9 + k;
		if (u < 18) return k * 9 + u - 9;
		const b = u - 18;
		return (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3);
	}),
);

function shuffle(list) {
	for (let i = list.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[list[i], list[j]] = [list[j], list[i]];
	}
	return list;
}

function candidates(g, i) {
	return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => PEERS[i].every((j) => g[j] !== n));
}

function fill(g) {
	const i = g.indexOf(0);
	if (i < 0) return true;
	for (const n of shuffle(candidates(g, i))) {
		g[i] = n;
		if (fill(g)) return true;
	}
	g[i] = 0;
	return false;
}

function count(g) {
	let best = -1, options;
	for (let i = 0; i < 81; i++) {
		if (g[i]) continue;
		const c = candidates(g, i);
		if (!c.length) return 0;
		if (best < 0 || c.length < options.length) [best, options] = [i, c];
	}
	if (best < 0) return 1;
	let n = 0;
	for (const v of options) {
		g[best] = v;
		n += count(g);
		if (n > 1) break;
	}
	g[best] = 0;
	return n;
}

function generate(level) {
	const solution = Array(81).fill(0);
	fill(solution);
	const puzzle = [...solution];
	let holes = 0;
	for (const i of shuffle([...Array(81).keys()])) {
		if (holes === HOLES[level]) break;
		puzzle[i] = 0;
		if (count(puzzle) === 1) holes++;
		else puzzle[i] = solution[i];
	}
	return { puzzle, solution };
}

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const tabs = [...document.querySelectorAll('[data-level]')];

let level = 'easy';
let puzzle, solution, values, notes, sel, pencil = false, done, timer, startedAt;
let fx = {};
let best = {};
const els = [];

function elapsed() {
	return Math.floor((Date.now() - startedAt) / 1000);
}

function clock(t) {
	return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

function draw() {
	const v = values[sel];
	values.forEach((value, i) => {
		const el = els[i];
		el.className = 'cell';
		if (puzzle[i]) el.classList.add('given');
		if (i === sel) el.classList.add('sel');
		else if (PEERS[sel].includes(i)) el.classList.add('peer');
		if (value && value === v) el.classList.add('same');
		if (value && PEERS[i].some((j) => values[j] === value)) el.classList.add('conflict');
		if (value) el.textContent = value;
		else el.innerHTML = notes[i] ? [...Array(9)].map((_, n) => `<i>${notes[i] & (1 << n) ? n + 1 : ''}</i>`).join('') : '';
		el.classList.toggle('notes', !value && !!notes[i]);
		if (fx[i]) el.classList.add(fx[i]);
	});
	$('pencil').setAttribute('aria-pressed', pencil);
	$('best').textContent = best[level] ? clock(best[level]) : '–';
}

function input(n) {
	if (done) return;
	if (puzzle[sel]) return window.sfx('error');
	fx = {};
	els.forEach((el) => el.classList.remove('shake', 'flash'));
	void boardEl.offsetWidth;
	let sound = 'tap';
	if (pencil && n) {
		if (!values[sel]) notes[sel] ^= 1 << (n - 1);
		sound = 'select';
	} else {
		values[sel] = values[sel] === n ? 0 : n;
		if (!n) notes[sel] = 0;
		if (values[sel]) PEERS[sel].forEach((j) => (notes[j] &= ~(1 << (n - 1))));
		const full = UNITS.filter((unit) => unit.includes(sel) && unit.every((j) => values[j]) && new Set(unit.map((j) => values[j])).size === 9);
		if (values[sel] && PEERS[sel].some((j) => values[j] === values[sel])) {
			fx[sel] = 'shake';
			sound = 'error';
		} else if (full.length) {
			full.flat().forEach((j) => (fx[j] = 'flash'));
			sound = 'ok';
		}
	}
	if (values.every((value, i) => value === solution[i])) {
		sound = 'win';
		done = true;
		clearInterval(timer);
		const t = elapsed();
		$('status').textContent = `Solved in ${clock(t)}`;
		if (!best[level] || t < best[level]) {
			best[level] = t;
			window.store.set('best', best);
		}
	}
	window.sfx(sound);
	draw();
}

function newGame() {
	({ puzzle, solution } = generate(level));
	values = [...puzzle];
	notes = Array(81).fill(0);
	fx = {};
	sel = puzzle.indexOf(0);
	done = false;
	clearInterval(timer);
	startedAt = Date.now();
	timer = setInterval(() => ($('time').textContent = clock(elapsed())), 250);
	$('time').textContent = '0:00';
	$('status').textContent = '';
	tabs.forEach((tab) => tab.setAttribute('aria-selected', tab.dataset.level === level));
	draw();
}

for (let b = 0; b < 9; b++) boardEl.append(Object.assign(document.createElement('div'), { className: 'box' }));
for (let i = 0; i < 81; i++) {
	const r = Math.floor(i / 9), c = i % 9;
	const el = document.createElement('div');
	el.addEventListener('pointerdown', () => {
		sel = i;
		draw();
	});
	boardEl.children[Math.floor(r / 3) * 3 + Math.floor(c / 3)].append(el);
	els.push(el);
}

document.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => input(+b.dataset.n)));
document.addEventListener('keydown', (e) => {
	const moves = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };
	if (e.key in moves) {
		const next = sel + moves[e.key];
		const sameRow = Math.abs(moves[e.key]) !== 1 || Math.floor(next / 9) === Math.floor(sel / 9);
		if (next >= 0 && next < 81 && sameRow) sel = next;
		draw();
	} else if (/^[1-9]$/.test(e.key)) input(+e.key);
	else if (['0', 'Backspace', 'Delete'].includes(e.key)) input(0);
	else if (e.key === 'p' || e.key === 'P') {
		pencil = !pencil;
		draw();
	} else if (e.key === 'n' || e.key === 'N') newGame();
	else return;
	e.preventDefault();
});

tabs.forEach((tab) =>
	tab.addEventListener('click', () => {
		level = tab.dataset.level;
		newGame();
	}),
);
$('pencil').addEventListener('click', () => {
	pencil = !pencil;
	draw();
});
$('new').addEventListener('click', newGame);
$('close').addEventListener('click', () => window.win?.close());

window.store.get('best').then((value) => {
	best = value ?? {};
	draw();
});
newGame();
