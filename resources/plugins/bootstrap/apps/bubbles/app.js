const COLORS = ['#f0915a', '#a9a2ff', '#8fd9b6', '#f2d16b', '#ef6f8a', '#6bb8f0'];
const R = 16;
const D = R * 2;
const COLS = 11;
const ROW = R * Math.sqrt(3);
const W = COLS * D;
const H = 540;
const LINE = H - 80;
const ROWS = Math.ceil(LINE / ROW) + 1;
const SX = W / 2;
const SY = H - 40;
const SPEED = 12;
const EVERY = 8;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const stats = document.getElementById('stats');

canvas.width = W * devicePixelRatio;
canvas.height = H * devicePixelRatio;
canvas.style.width = `${W}px`;
canvas.style.height = `${H}px`;
ctx.scale(devicePixelRatio, devicePixelRatio);

let grid = [];
let ceiling = 0;
let shots = 0;
let score = 0;
let best = 0;
let angle = Math.PI / 2;
let shot = null;
let current = 0;
let upcoming = 0;
let over = false;
let next = 0;
let sparks = [];
let shake = 0;
const keys = {};
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const cx = (r, c) => R + c * D + (r % 2) * R;
const cy = (r) => ceiling + R + r * ROW;
const random = () => Math.floor(Math.random() * COLORS.length);
const key = (r, c) => `${r},${c}`;

function burst(x, y, c) {
	if (calm) return;
	for (let i = 0; i < 6; i++) {
		const a = Math.random() * Math.PI * 2;
		const v = 1 + Math.random() * 3;
		sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, life: 30 });
	}
}

function around(r, c) {
	const o = r % 2;
	return [
		[r, c - 1],
		[r, c + 1],
		[r - 1, c - 1 + o],
		[r - 1, c + o],
		[r + 1, c - 1 + o],
		[r + 1, c + o],
	].filter(([a, b]) => grid[a]?.[b] !== undefined);
}

function flood(start, ok) {
	const seen = new Set(start.map(([r, c]) => key(r, c)));
	const queue = [...start];
	for (const [r, c] of queue) {
		for (const [a, b] of around(r, c)) {
			if (seen.has(key(a, b)) || !ok(a, b)) continue;
			seen.add(key(a, b));
			queue.push([a, b]);
		}
	}
	return queue;
}

function present() {
	const left = [...new Set(grid.flat().filter((v) => v !== null))];
	return left.length ? left[Math.floor(Math.random() * left.length)] : random();
}

function fill() {
	grid = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS - (r % 2) }, () => (r < 6 ? random() : null)));
	ceiling = 0;
}

function hud() {
	stats.textContent = `${score} · best ${best}`;
}

function newGame() {
	fill();
	shots = 0;
	score = 0;
	over = false;
	shot = null;
	current = present();
	upcoming = present();
	hud();
}

function fire() {
	if (over) return newGame();
	if (shot) return;
	shot = { x: SX, y: SY, vx: Math.cos(angle) * SPEED, vy: -Math.sin(angle) * SPEED, c: current };
	current = upcoming;
	upcoming = present();
	window.sfx('tap');
}

const clamp = (a) => Math.max(0.15, Math.min(Math.PI - 0.15, a));

const hits = () =>
	grid.some((row, r) => row.some((v, c) => v !== null && Math.hypot(cx(r, c) - shot.x, cy(r) - shot.y) < D - 4));

function land() {
	let spot = null;
	let dist = Infinity;
	grid.forEach((row, r) =>
		row.forEach((v, c) => {
			const d = Math.hypot(cx(r, c) - shot.x, cy(r) - shot.y);
			if (v !== null || d >= dist) return;
			if (r === 0 || around(r, c).some(([a, b]) => grid[a][b] !== null)) [spot, dist] = [[r, c], d];
		}),
	);
	const [r, c] = spot;
	grid[r][c] = shot.c;
	shot = null;
	window.sfx('place');
	const group = flood([[r, c]], (a, b) => grid[a][b] === grid[r][c]);
	if (group.length >= 3) {
		group.forEach(([a, b]) => {
			burst(cx(a, b), cy(a), grid[a][b]);
			grid[a][b] = null;
		});
		window.sfx('pop', group.length);
		const roots = grid[0].map((v, b) => [0, b]).filter(([, b]) => grid[0][b] !== null);
		const held = new Set(flood(roots, (a, b) => grid[a][b] !== null).map(([a, b]) => key(a, b)));
		let dropped = 0;
		grid.forEach((row, a) =>
			row.forEach((v, b) => {
				if (v === null || held.has(key(a, b))) return;
				burst(cx(a, b), cy(a), v);
				row[b] = null;
				dropped++;
			}),
		);
		score += group.length * 10 + dropped * 20;
		if (dropped) window.sfx('ok');
	}
	if (++shots % EVERY === 0) {
		ceiling += ROW;
		shake = calm ? 0 : 12;
		window.sfx('move');
	}
	if (grid.flat().every((v) => v === null)) {
		score += 500;
		fill();
		window.sfx('win');
	}
	if (!grid.flat().includes(current)) current = present();
	if (grid.some((row, a) => row.some((v) => v !== null && cy(a) + R > LINE))) {
		over = true;
		window.sfx('lose');
		if (score > best) {
			best = score;
			window.store.set('best', best);
		}
	}
	hud();
}

function update() {
	sparks = sparks.filter((p) => p.life-- > 0);
	sparks.forEach((p) => {
		p.x += p.vx;
		p.y += p.vy;
		p.vy += 0.15;
	});
	if (shake) shake--;
	if (keys.ArrowLeft) angle = clamp(angle + 0.03);
	if (keys.ArrowRight) angle = clamp(angle - 0.03);
	if (!shot || over) return;
	for (let step = 0; step < 4; step++) {
		shot.x += shot.vx / 4;
		shot.y += shot.vy / 4;
		if (shot.x < R || shot.x > W - R) {
			shot.vx *= -1;
			shot.x = Math.max(R, Math.min(W - R, shot.x));
		}
		if (shot.y - R <= ceiling || hits()) return land();
	}
}

function ball(x, y, c, s = 1) {
	ctx.fillStyle = COLORS[c];
	ctx.beginPath();
	ctx.arc(x, y, (R - 1) * s, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = '#ffffff55';
	ctx.beginPath();
	ctx.arc(x - R * 0.3 * s, y - R * 0.3 * s, R * 0.3 * s, 0, Math.PI * 2);
	ctx.fill();
}

function draw() {
	ctx.clearRect(0, 0, W, H);
	ctx.save();
	ctx.translate((Math.random() - 0.5) * shake * 0.6, (Math.random() - 0.5) * shake * 0.6);
	ctx.fillStyle = '#222225';
	ctx.fillRect(0, 0, W, ceiling);
	grid.forEach((row, r) => row.forEach((v, c) => v !== null && ball(cx(r, c), cy(r), v)));
	ctx.setLineDash([6, 6]);
	ctx.lineWidth = 2;
	ctx.strokeStyle = '#3a3a3e';
	ctx.beginPath();
	ctx.moveTo(0, LINE);
	ctx.lineTo(W, LINE);
	ctx.stroke();
	ctx.strokeStyle = '#ffffff40';
	ctx.beginPath();
	ctx.moveTo(SX, SY);
	ctx.lineTo(SX + Math.cos(angle) * 110, SY - Math.sin(angle) * 110);
	ctx.stroke();
	ctx.setLineDash([]);
	ball(SX, SY, current);
	ball(SX - 64, SY + 8, upcoming, 0.7);
	if (shot) ball(shot.x, shot.y, shot.c);
	sparks.forEach((p) => {
		ctx.globalAlpha = p.life / 30;
		ctx.fillStyle = COLORS[p.c];
		ctx.beginPath();
		ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
		ctx.fill();
	});
	ctx.globalAlpha = 1;
	ctx.restore();
	if (!over) return;
	ctx.fillStyle = '#0a0a0bcc';
	ctx.fillRect(0, 0, W, H);
	ctx.fillStyle = '#fff';
	ctx.textAlign = 'center';
	ctx.font = '600 24px -apple-system, BlinkMacSystemFont, sans-serif';
	ctx.fillText('Game over', W / 2, H / 2 - 10);
	ctx.font = '13px -apple-system, BlinkMacSystemFont, sans-serif';
	ctx.fillStyle = '#9a9aa0';
	ctx.fillText('Click or press space to play again', W / 2, H / 2 + 18);
}

function loop(t) {
	requestAnimationFrame(loop);
	if (t < next - 2) return;
	next = (t - next > 17 ? t : next) + 1000 / 60;
	update();
	draw();
}

canvas.addEventListener('pointermove', (e) => {
	const rect = canvas.getBoundingClientRect();
	const x = ((e.clientX - rect.left) * W) / rect.width;
	const y = ((e.clientY - rect.top) * H) / rect.height;
	const a = Math.atan2(SY - y, x - SX);
	angle = clamp(a < 0 ? (x < SX ? Math.PI : 0) : a);
});
canvas.addEventListener('pointerdown', fire);
document.getElementById('new').addEventListener('click', newGame);

document.addEventListener('keydown', (e) => {
	keys[e.key] = true;
	if (e.key === ' ') {
		e.preventDefault();
		if (!e.repeat) fire();
	} else if (e.key === 'n') newGame();
});
document.addEventListener('keyup', (e) => (keys[e.key] = false));

newGame();
requestAnimationFrame(loop);
window.store.get('best').then((v) => {
	best = v || 0;
	hud();
});
