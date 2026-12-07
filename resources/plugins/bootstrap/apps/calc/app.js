const $ = (id) => document.getElementById(id)
const OPERATORS = { '+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => a / b }
const ALIASES = { '*': '×', x: '×', '/': '÷', '-': '−', Enter: '=', ',': '.', Delete: 'Escape' }

let total = null
let operator = null
let entry = '0'
let fresh = false
let history = []

const format = (number) => (Number.isFinite(number) ? String(Number(number.toPrecision(12))) : 'Error')

function render() {
	$('value').textContent = entry
	$('expression').textContent = operator ? `${format(total)} ${operator}` : ''
	for (const button of document.querySelectorAll('.op')) {
		if (button.dataset.key !== '=') button.setAttribute('aria-pressed', fresh && button.dataset.key === operator)
	}
	$('tape').innerHTML = history.map((line) => `<li>${line}</li>`).join('')
	$('tape').scrollTop = $('tape').scrollHeight
}

function clear() {
	total = null
	operator = null
	entry = '0'
	fresh = false
}

function digit(key) {
	if (fresh || entry === 'Error') {
		entry = '0'
		fresh = false
	}
	if (key === '.') {
		if (!entry.includes('.')) entry += '.'
	} else if (entry.replace(/[-.]/g, '').length < 15) {
		entry = entry === '0' ? key : entry === '-0' ? `-${key}` : entry + key
	}
}

function calculate(key) {
	if (entry === 'Error') return
	if (operator && !fresh) entry = format(OPERATORS[operator](total, Number(entry)))
	if (entry === 'Error') {
		clear()
		entry = 'Error'
		return
	}
	total = Number(entry)
	operator = key
	fresh = true
}

function equals() {
	if (!operator || entry === 'Error') return
	const expression = `${format(total)} ${operator} ${entry}`
	const result = format(OPERATORS[operator](total, Number(entry)))
	clear()
	entry = result
	fresh = true
	history = [...history, `${expression} = ${result}`].slice(-20)
	window.store.set('history', history)
}

function press(key) {
	if (/^[0-9.]$/.test(key)) digit(key)
	else if (key in OPERATORS) calculate(key)
	else if (key === '=') equals()
	else if (key === 'Escape') clear()
	else if (entry === 'Error') return
	else if (key === 'Backspace') {
		if (!fresh) entry = entry.slice(0, -1).replace(/^-?$/, '0')
	} else if (key === '±') {
		entry = entry.startsWith('-') ? entry.slice(1) : `-${entry}`
		fresh = false
	} else if (key === '%') {
		entry = format(Number(entry) / 100)
		fresh = false
	} else return
	render()
	if (entry === 'Error') {
		window.sfx('error')
		$('value').classList.remove('shake')
		void $('value').offsetWidth
		$('value').classList.add('shake')
	} else window.sfx(key === '=' ? 'ok' : 'tap')
}

$('keys').addEventListener('click', (event) => {
	const button = event.target.closest('button')
	if (button) press(button.dataset.key)
})

document.addEventListener('keydown', (event) => {
	if (event.metaKey || event.ctrlKey || event.altKey) return
	if (event.target.tagName === 'BUTTON' && (event.key === 'Enter' || event.key === ' ')) return
	const key = ALIASES[event.key] ?? event.key
	if (!/^[0-9.%=±]$|^[+−×÷]$|^(Backspace|Escape)$/.test(key)) return
	event.preventDefault()
	press(key)
})

$('close').addEventListener('click', () => window.win?.close())

render()
window.store.get('history').then((saved) => {
	if (saved) history = saved
	render()
})
