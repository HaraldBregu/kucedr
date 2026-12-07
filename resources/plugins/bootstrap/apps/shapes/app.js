const $ = (id) => document.getElementById(id)
const INK = '#3b3355'
const COLOURS = ['#ff595e', '#ff9f1c', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff70a6']
const PRAISE = ['Bravo!', 'Super!', 'Wow!']
const SHAPES = {
	circle: 'M50 8a42 42 0 1 1 0 84a42 42 0 1 1 0-84z',
	square: 'M22 10h56a12 12 0 0 1 12 12v56a12 12 0 0 1-12 12H22a12 12 0 0 1-12-12V22a12 12 0 0 1 12-12z',
	triangle: 'M50 8l44 80H6z',
	star: 'M50 6l12.9 27.3 29.9 3.9-21.9 20.6 5.6 29.6L50 73l-26.5 14.4 5.6-29.6L7.2 37.2l29.9-3.9z',
	heart: 'M50 88C10 62 4 42 4 30a22 22 0 0 1 46-6a22 22 0 0 1 46 6c0 12-6 32-46 58z',
	diamond: 'M50 4l40 46-40 46-40-46z',
}

let level = 0
let stars = 0
let left = 0

const shuffle = (list) => [...list].sort(() => Math.random() - 0.5)
const random = (n) => Math.floor(Math.random() * n)

function svg(shape, colour, outline) {
	const paint = outline ? `fill="${colour}" fill-opacity=".15" stroke="${colour}" stroke-width="4" stroke-dasharray="8 6"` : `fill="${colour}"`
	return `<svg viewBox="-4 -4 108 108"><path d="${SHAPES[shape]}" ${paint} stroke-linejoin="round"/></svg>`
}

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
	const byColour = level >= 2
	const count = level === 0 ? 3 : 4
	const shape = shuffle(Object.keys(SHAPES))[0]
	const colours = shuffle(COLOURS)
	const items = byColour
		? colours.slice(0, count).map((colour) => ({ shape, colour, key: colour }))
		: shuffle(Object.keys(SHAPES)).slice(0, count).map((name, i) => ({ shape: name, colour: colours[i], key: name }))
	left = count
	$('slots').replaceChildren(...shuffle(items).map((item) => {
		const slot = document.createElement('div')
		slot.className = 'slot'
		slot.dataset.key = item.key
		slot.innerHTML = svg(item.shape, byColour ? item.colour : INK, true)
		return slot
	}))
	$('pieces').replaceChildren(...shuffle(items).map((item) => {
		const piece = document.createElement('div')
		piece.className = 'piece'
		piece.dataset.key = item.key
		piece.innerHTML = svg(item.shape, item.colour)
		piece.onpointerdown = (event) => grab(piece, event)
		return piece
	}))
}

function grab(piece, event) {
	if (piece.classList.contains('done')) return
	const { clientX: x, clientY: y } = event
	piece.setPointerCapture(event.pointerId)
	piece.classList.add('lift')
	sfx('select')
	piece.onpointermove = (move) => {
		piece.style.transform = `translate(${move.clientX - x}px, ${move.clientY - y}px) scale(1.08)`
	}
	piece.onpointerup = piece.onpointercancel = (up) => {
		piece.onpointermove = piece.onpointerup = piece.onpointercancel = null
		piece.classList.remove('lift')
		drop(piece, up.clientX, up.clientY)
	}
}

function drop(piece, x, y) {
	const slot = [...document.querySelectorAll('.slot:not(.filled)')].find((candidate) => {
		const rect = candidate.getBoundingClientRect()
		return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
	})
	if (slot?.dataset.key !== piece.dataset.key) {
		piece.style.transform = ''
		if (!slot) return sfx('move')
		play(slot, 'wobble')
		return sfx('error')
	}
	slot.classList.add('filled')
	slot.innerHTML = piece.innerHTML
	piece.classList.add('done')
	play(slot, 'bounce')
	sfx('place')
	left -= 1
	if (left) return sfx('ok')
	reward()
	setTimeout(round, 1400)
}

$('close').onclick = () => window.win?.close()

Promise.all([store.get('level'), store.get('stars')]).then(([savedLevel, savedStars]) => {
	level = Number(savedLevel) || 0
	stars = Number(savedStars) || 0
	round()
})
