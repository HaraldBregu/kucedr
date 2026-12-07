const $ = (id) => document.getElementById(id)
const THINGS = ['🍎', '🐞', '⭐', '🐟', '🌸', '🚗', '🎈', '🐤', '🍓', '⚽', '🦋', '🍪']
const COLORS = ['#ff7b6b', '#4cb8f0', '#5cc46c', '#ffc93c', '#b07ce8']
const LEVELS = 3

let level = 0
let stars = 0
let answer = 0
let prompt = ''
let busy = false

const random = (n) => Math.floor(Math.random() * n)
const shuffle = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item)

function say(text) {
	if (!window.speechSynthesis || !text) return
	speechSynthesis.cancel()
	const utterance = new SpeechSynthesisUtterance(text)
	utterance.lang = navigator.language
	utterance.rate = 0.85
	speechSynthesis.speak(utterance)
}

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

function group(count, thing, cols, rows) {
	const box = document.createElement('div')
	box.className = 'group'
	for (const cell of shuffle([...Array(cols * rows).keys()]).slice(0, count)) {
		const item = document.createElement('span')
		item.textContent = thing
		item.style.left = `${((cell % cols) + 0.3 + Math.random() * 0.4) / cols * 100}%`
		item.style.top = `${(Math.floor(cell / cols) + 0.3 + Math.random() * 0.4) / rows * 100}%`
		box.append(item)
	}
	return box
}

function next() {
	busy = false
	renderStars(stars)
	const thing = THINGS[random(THINGS.length)]
	const low = level < 2 ? 1 : 2
	const max = level ? 10 : 5
	if (level < 2) {
		answer = 1 + random(max)
		prompt = ''
		$('board').replaceChildren(group(answer, thing, 5, 3))
	} else {
		const a = 1 + random(9)
		const b = 1 + random(10 - a)
		const plus = document.createElement('b')
		plus.textContent = '+'
		answer = a + b
		prompt = `${a} + ${b}`
		$('board').replaceChildren(group(a, thing, 3, 3), plus, group(b, thing, 3, 3))
	}
	$('say').hidden = !prompt
	say(prompt)
	const options = new Set([answer])
	while (options.size < 3) options.add(low + random(max - low + 1))
	$('choices').replaceChildren(...[...options].sort((x, y) => x - y).map((value) => {
		const button = document.createElement('button')
		button.textContent = value
		button.onclick = () => pick(button, value)
		return button
	}))
}

function pick(button, value) {
	if (busy) return
	say(String(value))
	if (value !== answer) {
		sfx('error')
		play(button, 'wobble')
		return
	}
	busy = true
	sfx('ok')
	play(button, 'bounce')
	award(1)
	setTimeout(next, 1400)
}

$('say').onclick = () => say(prompt)
$('close').onclick = () => window.win?.close()

Promise.all([store.get('level'), store.get('stars')]).then(([savedLevel, savedStars]) => {
	level = Math.min(Number(savedLevel) || 0, LEVELS - 1)
	stars = Number(savedStars) || 0
	next()
})
