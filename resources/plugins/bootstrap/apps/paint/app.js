const $ = (id) => document.getElementById(id)
const COLOURS = ['#ff7b6b', '#ffa94d', '#ffc93c', '#5cc46c', '#4cb8f0', '#b07ce8', '#8b5a3c', '#2b2b2b']
const STAMPS = ['⭐', '❤️', '🌸', '🐱', '🐶', '🦋', '🌈', '☀️']
const FILE = 'picture.png'
const canvas = $('canvas')
const ctx = canvas.getContext('2d')
const files = typeof window.app?.writeAppStoreFile === 'function'

let tool = COLOURS[0]
let size = 16
let undos = []
let saving
let disarm

const point = (event) => {
	const rect = canvas.getBoundingClientRect()
	return [event.clientX - rect.left, event.clientY - rect.top]
}

function line(from, to) {
	ctx.beginPath()
	ctx.moveTo(...from)
	ctx.lineTo(...to)
	ctx.stroke()
}

function wipe() {
	ctx.fillStyle = '#fff'
	ctx.fillRect(0, 0, canvas.width, canvas.height)
}

function snapshot() {
	undos = [...undos.slice(-19), ctx.getImageData(0, 0, canvas.width, canvas.height)]
}

function save() {
	if (!files) return
	clearTimeout(saving)
	saving = setTimeout(() => canvas.toBlob(async (blob) => {
		await window.app.writeAppStoreFile(FILE, new Uint8Array(await blob.arrayBuffer())).catch(() => {})
	}, 'image/png'), 500)
}

function select(value) {
	if (STAMPS.includes(value) || value === 'eraser' || COLOURS.includes(value)) tool = value
	else size = value
	for (const button of document.querySelectorAll('[data-tool]')) button.setAttribute('aria-pressed', button.dataset.tool === tool)
	for (const button of document.querySelectorAll('[data-size]')) button.setAttribute('aria-pressed', Number(button.dataset.size) === size)
}

function button(parent, value, label) {
	const element = document.createElement('button')
	element.dataset.tool = value
	element.setAttribute('aria-label', label)
	element.onclick = () => {
		sfx('select')
		select(value)
	}
	parent.append(element)
	return element
}

canvas.onpointerdown = (event) => {
	snapshot()
	let last = point(event)
	if (STAMPS.includes(tool)) {
		ctx.font = `${32 + size * 1.5}px sans-serif`
		ctx.fillText(tool, ...last)
		sfx('pop', Math.floor(Math.random() * 12))
		return save()
	}
	canvas.setPointerCapture(event.pointerId)
	ctx.strokeStyle = tool === 'eraser' ? '#fff' : tool
	ctx.lineWidth = tool === 'eraser' ? size * 2 : size
	line(last, last)
	sfx('tap')
	canvas.onpointermove = (move) => {
		const next = point(move)
		line(last, next)
		last = next
	}
	canvas.onpointerup = canvas.onpointercancel = () => {
		canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = null
		save()
	}
}

$('undo').onclick = () => {
	const image = undos.pop()
	if (!image) return sfx('error')
	ctx.putImageData(image, 0, 0)
	sfx('move')
	save()
}

$('clear').onclick = () => {
	const clear = $('clear')
	clearTimeout(disarm)
	if (!clear.classList.contains('armed')) {
		clear.classList.add('armed')
		sfx('select')
		disarm = setTimeout(() => clear.classList.remove('armed'), 2500)
		return
	}
	clear.classList.remove('armed')
	snapshot()
	wipe()
	sfx('place')
	save()
}

for (const colour of COLOURS) button($('colours'), colour, 'Colour').style.background = colour
for (const stamp of STAMPS) button($('stamps'), stamp, 'Stamp').textContent = stamp
for (const element of document.querySelectorAll('[data-size]')) {
	element.onclick = () => {
		sfx('tap')
		select(Number(element.dataset.size))
	}
}
document.querySelector('[data-tool=eraser]').onclick = () => {
	sfx('select')
	select('eraser')
}
$('close').onclick = () => window.win?.close()

canvas.width = canvas.clientWidth * devicePixelRatio
canvas.height = canvas.clientHeight * devicePixelRatio
ctx.scale(devicePixelRatio, devicePixelRatio)
ctx.lineCap = ctx.lineJoin = 'round'
ctx.textAlign = 'center'
ctx.textBaseline = 'middle'
wipe()
select(tool)
select(size)
if (files) {
	window.app.readAppStoreFile(FILE)
		.then((data) => createImageBitmap(new Blob([data], { type: 'image/png' })))
		.then((image) => ctx.drawImage(image, 0, 0, canvas.clientWidth, canvas.clientHeight))
		.catch(() => {})
}
