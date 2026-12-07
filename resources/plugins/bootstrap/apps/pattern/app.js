const $ = (id) => document.getElementById(id)
const THINGS = ['🍎', '🍌', '🍇', '🐶', '🐱', '🐸', '⭐', '🌙', '🔴', '🔵', '🟡', '🟢']
const COLOURS = ['#ff7b6b', '#4cb8f0', '#5cc46c', '#ffc93c', '#b07ce8']
const PRAISE = ['Bravo!', 'Super!', 'Wow!']
const UNITS = [['AB'], ['AB', 'AAB', 'ABB'], ['ABC', 'AAB', 'ABB'], ['ABC', 'AABB', 'ABAC', 'ABCB']]

let level = 0
let stars = 0
let answer = ''
let busy = false

const shuffle = (list) => [...list].sort(() => Math.random() - 0.5)
const random = (n) => Math.floor(Math.random() * n)

function play(element, name) {
	element.classList.remove(name)
	void element.offsetWidth
	element.classList.add(name)
}

function say(text) {
	if (!window.speechSynthesis || $('mute').getAttribute('aria-pressed') === 'true') return
	const utterance = new SpeechSynthesisUtterance(text)
	utterance.lang = navigator.language
	speechSynthesis.cancel()
	speechSynthesis.speak(utterance)
}

function confetti() {
	for (let i = 0; i < 30; i++) {
		const bit = document.createElement('i')
		bit.className = 'bit'
		bit.style.left = `${Math.random() * 100}%`
		bit.style.background = COLOURS[i % COLOURS.length]
		bit.style.animationDelay = `${Math.random() * 0.3}s`
		bit.style.setProperty('--x', `${Math.random() * 160 - 80}px`)
		document.querySelector('main').append(bit)
		setTimeout(() => bit.remove(), 1800)
	}
}

function show(fresh) {
	$('level').textContent = level + 1
	$('stars').innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="${i < stars ? 'on' : ''}${fresh && i === stars - 1 ? ' new' : ''}">⭐</span>`).join('')
}

function reward() {
	stars += 1
	show(true)
	say(PRAISE[random(PRAISE.length)])
	if (stars < 5) sfx('ok')
	else {
		stars = 0
		level += 1
		sfx('win')
		confetti()
	}
	store.set('level', level)
	store.set('stars', stars)
}

function round() {
	show()
	const options = UNITS[Math.min(level, UNITS.length - 1)]
	const unit = options[random(options.length)]
	const things = shuffle(THINGS)
	const items = [...unit].map((letter) => things['ABC'.indexOf(letter)])
	const length = unit.length * 2 + random(unit.length)
	answer = items[length % unit.length]
	$('row').replaceChildren(...Array.from({ length: length + 1 }, (_, i) => {
		const cell = document.createElement('span')
		cell.textContent = i < length ? items[i % unit.length] : '?'
		if (i === length) cell.className = 'ask'
		return cell
	}))
	const others = [...new Set([...items, ...things.slice(3)])].filter((item) => item !== answer)
	$('choices').replaceChildren(...shuffle([answer, ...others.slice(0, 2)]).map((item) => {
		const button = document.createElement('button')
		button.textContent = item
		button.onclick = () => choose(button, item)
		return button
	}))
	busy = false
}

function choose(button, item) {
	if (busy) return
	if (item !== answer) {
		play(button, 'wobble')
		return sfx('error')
	}
	busy = true
	const ask = $('row').lastElementChild
	ask.className = ''
	ask.textContent = item
	play(ask, 'bounce')
	play(button, 'bounce')
	reward()
	setTimeout(round, 1400)
}

$('close').onclick = () => window.win?.close()

Promise.all([store.get('level'), store.get('stars')]).then(([savedLevel, savedStars]) => {
	level = Number(savedLevel) || 0
	stars = Number(savedStars) || 0
	round()
})
