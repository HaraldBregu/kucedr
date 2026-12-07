const SIZES = { small: [9, 9, 10], medium: [16, 16, 40], large: [16, 30, 99] };
const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const tabs = [...document.querySelectorAll('[data-size]')];

let size = 'small';
let rows, cols, mines, cells, els, started, over, opened, timer, startedAt, cursor;
let best = {};

function neighbors(i) {
	const r = Math.floor(i / cols), c = i % cols, out = [];
	for (let dr = -1; dr <= 1; dr++)
		for (let dc = -1; dc <= 1; dc++) {
			const nr = r + dr, nc = c + dc;
			if ((dr || dc) && nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
		}
	return out;
}

function plant(safe) {
	const keep = new Set([safe, ...neighbors(safe)]);
	const pool = cells.map((_, i) => i).filter((i) => !keep.has(i));
	for (let k = 0; k < mines; k++) {
		const j = k + Math.floor(Math.random() * (pool.length - k));
		[pool[k], pool[j]] = [pool[j], pool[k]];
		cells[pool[k]].mine = true;
	}
	cells.forEach((cell, i) => (cell.n = neighbors(i).filter((j) => cells[j].mine).length));
}

function elapsed() {
	return Math.floor((Date.now() - startedAt) / 1000);
}

function finish(won) {
	over = true;
	clearInterval(timer);
	cells.forEach((cell) => cell.mine && (won ? (cell.flag = true) : (cell.shown = !cell.flag)));
	window.sfx(won ? 'win' : 'lose');
	if (!won) {
		boardEl.classList.add('shake');
		return ($('status').textContent = 'Boom. Try again.');
	}
	const t = elapsed();
	$('status').textContent = `Cleared in ${t}s`;
	if (!(best[size] <= t)) {
		best[size] = t;
		window.store.set('best', best);
	}
}

function reveal(i) {
	const stack = [i];
	while (stack.length) {
		const j = stack.pop(), cell = cells[j];
		if (cell.open || cell.flag) continue;
		cell.open = true;
		cell.d = Math.min(12, Math.max(Math.abs(Math.floor(j / cols) - Math.floor(i / cols)), Math.abs((j % cols) - (i % cols))));
		if (cell.mine) {
			cell.hit = true;
			return finish(false);
		}
		opened++;
		if (!cell.n) stack.push(...neighbors(j));
	}
	if (opened === rows * cols - mines) finish(true);
}

function chord(i) {
	const around = neighbors(i);
	if (around.filter((j) => cells[j].flag).length !== cells[i].n) return;
	around.forEach((j) => !over && reveal(j));
}

function open(i) {
	if (over || cells[i].flag) return;
	if (!started) {
		started = true;
		plant(i);
		startedAt = Date.now();
		timer = setInterval(() => ($('time').textContent = elapsed()), 250);
	}
	const before = opened;
	cells[i].open ? chord(i) : reveal(i);
	const n = opened - before;
	if (!over && n) n > 1 ? window.sfx('pop', Math.ceil(Math.log2(n)) * 2) : window.sfx('tap');
	draw();
}

function flag(i) {
	if (over || cells[i].open) return;
	cells[i].flag = !cells[i].flag;
	window.sfx('place');
	draw();
}

function draw() {
	cells.forEach((cell, i) => {
		const el = els[i];
		const wrong = over && cell.flag && !cell.mine;
		el.className = 'cell';
		el.textContent = '';
		if (i === cursor) el.classList.add('cursor');
		if (cell.hit) el.classList.add('hit');
		if (wrong) el.classList.add('wrong');
		if (cell.flag && !wrong) el.classList.add('flag');
		else if (cell.hit || cell.shown) el.classList.add('open', 'mine');
		else if (cell.open) {
			el.classList.add('open', `n${cell.n}`);
			el.style.setProperty('--d', cell.d);
			if (cell.n) el.textContent = cell.n;
		}
	});
	$('left').textContent = mines - cells.filter((cell) => cell.flag).length;
	$('best').textContent = size in best ? `${best[size]}s` : '–';
}

function newGame() {
	[rows, cols, mines] = SIZES[size];
	cells = Array.from({ length: rows * cols }, () => ({ mine: false, open: false, flag: false, n: 0 }));
	started = over = false;
	opened = cursor = 0;
	clearInterval(timer);
	$('time').textContent = '0';
	$('status').textContent = '';
	boardEl.classList.remove('shake');
	tabs.forEach((tab) => tab.setAttribute('aria-selected', tab.dataset.size === size));
	const stage = boardEl.parentElement;
	const s = Math.min(36, Math.floor((stage.clientWidth - 18) / cols) - 2, Math.floor((stage.clientHeight - 18) / rows) - 2);
	boardEl.style.setProperty('--s', `${s}px`);
	boardEl.style.gridTemplateColumns = `repeat(${cols}, var(--s))`;
	els = cells.map((_, i) => {
		const el = document.createElement('div');
		el.dataset.i = i;
		return el;
	});
	boardEl.replaceChildren(...els);
	draw();
}

boardEl.addEventListener('pointerdown', () => boardEl.classList.remove('kb'));
boardEl.addEventListener('click', (e) => e.target.dataset.i && open(+e.target.dataset.i));
boardEl.addEventListener('contextmenu', (e) => {
	e.preventDefault();
	if (e.target.dataset.i) flag(+e.target.dataset.i);
});

document.addEventListener('keydown', (e) => {
	const moves = { ArrowUp: -cols, ArrowDown: cols, ArrowLeft: -1, ArrowRight: 1 };
	if (e.key in moves) {
		const next = cursor + moves[e.key];
		const sameRow = Math.abs(moves[e.key]) !== 1 || Math.floor(next / cols) === Math.floor(cursor / cols);
		if (next >= 0 && next < cells.length && sameRow) cursor = next;
		boardEl.classList.add('kb');
		draw();
	} else if (e.key === ' ' || e.key === 'Enter') open(cursor);
	else if (e.key === 'f' || e.key === 'F') flag(cursor);
	else if (e.key === 'n' || e.key === 'N') newGame();
	else return;
	e.preventDefault();
});

tabs.forEach((tab) =>
	tab.addEventListener('click', () => {
		size = tab.dataset.size;
		newGame();
	}),
);
$('new').addEventListener('click', newGame);
$('close').addEventListener('click', () => window.win?.close());

window.store.get('best').then((value) => {
	best = value ?? {};
	draw();
});
newGame();
