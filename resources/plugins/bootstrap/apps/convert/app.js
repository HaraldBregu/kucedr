const $ = (id) => document.getElementById(id)

const UNITS = {
	Length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 },
	Mass: { kg: 1, g: 0.001, mg: 1e-6, t: 1000, lb: 0.45359237, oz: 0.028349523125 },
	Temperature: { '°C': 1, '°F': 5 / 9, K: 1 },
	Data: { B: 1, bit: 0.125, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3 },
	Time: { s: 1, ms: 0.001, min: 60, h: 3600, day: 86400, week: 604800, year: 31557600 }
}
const OFFSET = { '°C': 273.15, '°F': 459.67 }

const units = () => UNITS[$('category').value]
const options = (names) => names.map((name) => `<option>${name}</option>`).join('')
const format = (number) => (Number.isFinite(number) ? String(Number(number.toPrecision(10))) : '')

function convert(value, from, to) {
	const list = units()
	return ((value + (OFFSET[from] ?? 0)) * list[from]) / list[to] - (OFFSET[to] ?? 0)
}

function update(source) {
	const [input, output, from, to] = source === 'from' ? ['from-value', 'to-value', 'from-unit', 'to-unit'] : ['to-value', 'from-value', 'to-unit', 'from-unit']
	const value = $(input).valueAsNumber
	$(output).value = Number.isNaN(value) ? '' : format(convert(value, $(from).value, $(to).value))
}

function pickCategory() {
	const names = Object.keys(units())
	$('from-unit').innerHTML = $('to-unit').innerHTML = options(names)
	$('to-unit').selectedIndex = 1
	update('from')
}

$('category').innerHTML = options(Object.keys(UNITS))
$('category').addEventListener('change', () => {
	window.sfx('tap')
	pickCategory()
})
$('from-value').addEventListener('input', () => update('from'))
$('to-value').addEventListener('input', () => update('to'))
$('from-unit').addEventListener('change', () => update('from'))
$('to-unit').addEventListener('change', () => update('from'))
pickCategory()

function hslToRgb(h, s, l) {
	s /= 100
	l /= 100
	const a = s * Math.min(l, 1 - l)
	const channel = (n) => {
		const k = (n + h / 30) % 12
		return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255)
	}
	return [channel(0), channel(8), channel(4)]
}

function rgbToHsl(r, g, b) {
	r /= 255
	g /= 255
	b /= 255
	const max = Math.max(r, g, b)
	const min = Math.min(r, g, b)
	const d = max - min
	const l = (max + min) / 2
	const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
	const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
	return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)]
}

const toHex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`
const numbers = (text) => (text.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)

const PARSE = {
	hex: (text) => {
		let hex = text.trim().replace(/^#/, '')
		if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return null
		if (hex.length === 3) hex = [...hex].map((c) => c + c).join('')
		return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))
	},
	rgb: (text) => {
		const values = numbers(text)
		return values.length === 3 && values.every((v) => v >= 0 && v <= 255) ? values.map(Math.round) : null
	},
	hsl: (text) => {
		const [h, s, l] = numbers(text)
		return l !== undefined && s >= 0 && s <= 100 && l >= 0 && l <= 100 ? hslToRgb(((h % 360) + 360) % 360, s, l) : null
	},
	picker: (text) => PARSE.hex(text)
}

function showColour(rgb, source) {
	const fields = { hex: toHex(rgb), rgb: `rgb(${rgb.join(', ')})`, hsl: `hsl(${rgbToHsl(...rgb).map((v, i) => (i ? `${v}%` : v)).join(', ')})`, picker: toHex(rgb) }
	for (const [id, text] of Object.entries(fields)) {
		if (id !== source) $(id).value = text
		$(id).removeAttribute('aria-invalid')
	}
}

for (const id of Object.keys(PARSE)) {
	$(id).addEventListener('input', () => {
		const rgb = PARSE[id]($(id).value)
		if (rgb) showColour(rgb, id)
		else $(id).setAttribute('aria-invalid', 'true')
	})
	$(id).addEventListener('change', () => {
		if (!$(id).hasAttribute('aria-invalid')) return
		window.sfx('error')
		$(id).classList.remove('shake')
		void $(id).offsetWidth
		$(id).classList.add('shake')
	})
}
showColour(PARSE.hex($('picker').value))

document.querySelector('.tabs').addEventListener('click', (event) => {
	const tab = event.target.closest('[role=tab]')
	if (!tab) return
	window.sfx('tap')
	for (const other of document.querySelectorAll('[role=tab]')) {
		other.setAttribute('aria-selected', other === tab)
		$(other.getAttribute('aria-controls')).hidden = other !== tab
	}
})

$('close').addEventListener('click', () => window.win?.close())
