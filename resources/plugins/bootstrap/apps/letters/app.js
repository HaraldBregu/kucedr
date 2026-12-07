const $ = (id) => document.getElementById(id)
const WORDS = { A: '🍎', B: '🐝', C: '🐱', D: '🐶', E: '🥚', F: '🐟', G: '🍇', H: '🏠', I: '🍦', J: '🧃', K: '🪁', L: '🦁', M: '🐵', N: '👃', O: '🐙', P: '🐷', Q: '👑', R: '🐰', S: '☀️', T: '🐢', U: '☂️', V: '🎻', W: '🐋', X: '❌', Y: '🪀', Z: '🦓' }
const LETTERS = Object.keys(WORDS)
const COLORS = ['#ff7b6b', '#4cb8f0', '#5cc46c', '#ffc93c', '#b07ce8']
const LEVELS = 3

let level = 0
let stars = 0
let target = ''
let busy = false

const random = (n) => Math.floor(Math.random() * n)
const tile = (letter) => (level ? letter.toLowerCase() : letter)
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

function next() {
	busy = false
	renderStars(stars)
	target = LETTERS[random(LETTERS.length)]
	$('picture').textContent = WORDS[target]
	$('shown').textContent = level === 2 ? target : window.speechSynthesis ? '' : tile(target)
	say(target)
	const options = new Set([target])
	while (options.size < 3) options.add(LETTERS[random(LETTERS.length)])
	$('choices').replaceChildren(...[...options].sort(() => Math.random() - 0.5).map((letter) => {
		const button = document.createElement('button')
		button.textContent = tile(letter)
		button.onclick = () => pick(button, letter)
		return button
	}))
}

function pick(button, letter) {
	if (busy) return
	say(letter)
	if (letter !== target) {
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

$('say').onclick = () => say(target)
$('close').onclick = () => window.win?.close()

Promise.all([store.get('level'), store.get('stars')]).then(([savedLevel, savedStars]) => {
	level = Math.min(Number(savedLevel) || 0, LEVELS - 1)
	stars = Number(savedStars) || 0
	next()
})
