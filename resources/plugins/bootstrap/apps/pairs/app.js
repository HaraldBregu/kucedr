const $ = (id) => document.getElementById(id)
const ANIMALS = ['🐶', '🐱', '🐭', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵']
const COLORS = ['#ff7b6b', '#4cb8f0', '#5cc46c', '#ffc93c', '#b07ce8']
const SIZES = [6, 8, 12]
const LEVELS = SIZES.length

let level = 0
let stars = 0
let open = []
let pairs = 0
let found = 0
let moves = 0

const shuffle = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item)
function play(element, name) {
	element.classList.remove(name)
	void element.offsetWidth
	element.classList.add(name)
}

function confetti() {
	for (let i = 0; i < 30; i++) {
		const bit = document.createElement('i')
		bit.className = 'bit'
		bit.style.left = `${Math.random() * 100}%`
		bit.style.background = COLORS[i % COLORS.length]
		bit.style.animationDelay = `${Math.random() * 0.3}s`
		bit.style.setProperty('--x', `${Math.random() * 160 - 80}px`)
		document.querySelector('main').append(bit)
		setTimeout(() => bit.remove(), 1800)
	}
}

function renderStars(filled, from = filled) {
	$('level').textContent = level + 1
	$('stars').replaceChildren(...[0, 1, 2, 3, 4].map((i) => {
		const star = document.createElement('span')
		star.textContent = '⭐'
		star.className = i < from ? 'on' : i < filled ? 'on new' : ''
		return star
	}))
}

function award(count) {
	renderStars(Math.min(stars + count, 5), stars)
	stars += count
	if (stars >= 5) {
		stars -= 5
		level = Math.min(level + 1, LEVELS - 1)
		setTimeout(() => {
			sfx('win')
			confetti()
		}, 300)
	}
	store.set('level', level)
	store.set('stars', stars)
}

function next() {
	renderStars(stars)
	pairs = SIZES[level] / 2
	found = 0
	moves = 0
	open = []
	const animals = shuffle(ANIMALS).slice(0, pairs)
	$('board').style.setProperty('--cols', pairs === 3 ? 3 : 4)
	$('board').replaceChildren(...shuffle([...animals, ...animals]).map((animal) => {
		const card = document.createElement('button')
		card.className = 'tile'
		card.setAttribute('aria-label', 'Card')
		card.innerHTML = `<span class="inner"><span class="back">🐾</span><span class="face">${animal}</span></span>`
		card.onclick = () => flip(card, animal)
		return card
	}))
}

function flip(card, animal) {
	if (open.length === 2 || card.classList.contains('up')) return
	sfx('tap')
	card.classList.add('up')
	open.push({ card, animal })
	if (open.length < 2) return
	moves += 1
	const [a, b] = open
	if (a.animal !== b.animal) {
		setTimeout(() => {
			sfx('move')
			play(a.card, 'wobble')
			play(b.card, 'wobble')
		}, 600)
		setTimeout(() => {
			a.card.classList.remove('up')
			b.card.classList.remove('up')
			open = []
		}, 1100)
		return
	}
	open = []
	found += 1
	sfx('pop', found)
	a.card.classList.add('done')
	b.card.classList.add('done')
	if (found < pairs) return
	setTimeout(() => {
		sfx('ok')
		award(moves <= pairs + 2 ? 3 : moves <= pairs * 2 + 1 ? 2 : 1)
	}, 500)
	setTimeout(next, 2400)
}

$('close').onclick = () => window.win?.close()

Promise.all([store.get('level'), store.get('stars')]).then(([savedLevel, savedStars]) => {
	level = Math.min(Number(savedLevel) || 0, LEVELS - 1)
	stars = Number(savedStars) || 0
	next()
})
