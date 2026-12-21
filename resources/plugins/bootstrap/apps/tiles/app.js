const SYMBOLS = ['🍎', '🍋', '🍇', '🍒', '🥝', '🌵', '🌻', '🍄', '🐟', '🐢', '🦋', '🐝', '⭐', '🌙', '❄️', '🔥', '💎', '🎈', '🔔', '🍀', '🐚'];
const TW = 48;
const TH = 60;
const DEPTH = 5;

const board = document.getElementById('board');
const stats = document.getElementById('stats');
const msg = document.getElementById('msg');

const SPOTS = [];
for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) SPOTS.push([x * 2 + 2, y * 2, 0]);
SPOTS.push([0, 5, 0], [18, 5, 0]);
for (let y = 1; y < 5; y++) for (let x = 1; x < 7; x++) SPOTS.push([x * 2 + 2, y * 2, 1]);
for (let y = 2; y < 4; y++) for (let x = 2; x < 6; x++) SPOTS.push([x * 2 + 2, y * 2, 2]);
SPOTS.push([8, 5, 3], [10, 5, 3]);

let tiles = [];
let past = [];
let picked = null;
let wins = 0;

function shuffle(list) {
	for (let i = list.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[list[i], list[j]] = [list[j], list[i]];
	}
	return list;
}

const near = (t, dx, dz) =>
	tiles.some((o) => !o.gone && o.z === t.z + dz && Math.abs(o.x - t.x - dx) < (dz ? 2 : 1) && Math.abs(o.y - t.y) < 2);
const free = (t) => !t.gone && !near(t, 0, 1) && (!near(t, -2, 0) || !near(t, 2, 0));

const tileEl = (t) => board.querySelector(`.tile[data-i="${tiles.indexOf(t)}"]`);

function pair() {
	const open = tiles.filter(free);
	for (const a of open) {
		const b = open.find((o) => o !== a && o.s === a.s);
		if (b) return [a, b];
	}
	return null;
}

function assign(list, symbols) {
	for (let tries = 0; tries < 300; tries++) {
		const order = [];
		while (order.length < list.length) {
			const open = shuffle(list.filter(free));
			if (open.length < 2) break;
			open[0].gone = open[1].gone = true;
			order.push(open[0], open[1]);
		}
		list.forEach((t) => (t.gone = false));
		if (order.length === list.length) {
			shuffle(symbols);
			order.forEach((t, i) => (t.s = symbols[i >> 1]));
			return true;
		}
	}
	return false;
}

function newGame() {
	tiles = SPOTS.map(([x, y, z]) => ({ x, y, z, s: '', gone: false }));
	assign(tiles, [...SYMBOLS, ...SYMBOLS]);
	past = [];
	picked = null;
	render();
}

function save() {
	past.push(tiles.map((t) => [t.s, t.gone]));
}

function undo() {
	const snap = past.pop();
	if (!snap) return;
	window.sfx('tap');
	tiles.forEach((t, i) => ([t.s, t.gone] = snap[i]));
	picked = null;
	render();
}

function reshuffle() {
	const rest = tiles.filter((t) => !t.gone);
	if (!rest.length) return;
	window.sfx('tap');
	save();
	if (!assign(rest, rest.map((t) => t.s).sort().filter((_, i) => i % 2 === 0))) past.pop();
	picked = null;
	render();
}

function hint() {
	const found = pair();
	window.sfx('tap');
	if (found) render(found);
}

function render(hinted = []) {
	board.replaceChildren();
	tiles.forEach((t, i) => {
		if (t.gone) return;
		const el = document.createElement('div');
		el.className = `tile${free(t) ? ' free' : ''}${t === picked ? ' picked' : ''}${hinted.includes(t) ? ' hint' : ''}`;
		el.textContent = t.s;
		el.dataset.i = i;
		el.style.left = `${(t.x * TW) / 2 - t.z * DEPTH}px`;
		el.style.top = `${(t.y * TH) / 2 - t.z * DEPTH}px`;
		el.style.zIndex = t.z * 1000 + t.y * 30 + t.x;
		board.append(el);
	});
	const left = tiles.filter((t) => !t.gone).length;
	stats.textContent = `${left} tiles · ${wins} wins`;
	msg.textContent = !left ? 'Board cleared' : pair() ? '' : 'No moves left. Shuffle or undo.';
	msg.hidden = !msg.textContent;
}

board.addEventListener('click', (e) => {
	const t = tiles[e.target.closest('.tile')?.dataset.i];
	if (!t || !free(t)) return;
	if (!picked || picked === t) {
		window.sfx(picked ? 'tap' : 'select');
		picked = picked ? null : t;
		return render();
	}
	const both = [picked, t];
	picked = null;
	if (both[0].s !== t.s) {
		window.sfx('error');
		render();
		return both.forEach((o) => tileEl(o).classList.add('shake'));
	}
	const ghosts = both.map(tileEl);
	save();
	t.gone = both[0].gone = true;
	const left = tiles.filter((o) => !o.gone).length;
	if (!left) {
		wins++;
		window.store.set('wins', wins);
		window.sfx('win');
	} else if (!pair()) window.sfx('lose');
	else window.sfx('pop', Math.floor((tiles.length - left) / 7));
	render();
	ghosts.forEach((el) => {
		el.className = 'tile out';
		board.append(el);
	});
});

document.getElementById('hint').addEventListener('click', hint);
document.getElementById('shuffle').addEventListener('click', reshuffle);
document.getElementById('undo').addEventListener('click', undo);
document.getElementById('new').addEventListener('click', newGame);

document.addEventListener('keydown', (e) => {
	if (e.key === 'h') hint();
	else if (e.key === 's') reshuffle();
	else if (e.key === 'z' || e.key === 'u') undo();
	else if (e.key === 'n') newGame();
});

newGame();
window.store.get('wins').then((w) => {
	wins = w || 0;
	render();
});
