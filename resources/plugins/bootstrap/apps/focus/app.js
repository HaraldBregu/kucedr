const $ = (id) => document.getElementById(id)
const today = () => new Date().toDateString()

let lengths = { focus: 25, break: 5 }
let done = { date: today(), count: 0 }
let phase = 'focus'
let left = lengths.focus * 60
let end = 0
let timer = null
let audio = null

function render() {
	const total = lengths[phase] * 60
	const progress = Math.min(1, Math.max(0, 1 - left / total))
	$('time').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`
	$('arc').style.strokeDasharray = `${progress * 100} 100`
	$('phase').textContent = phase === 'focus' ? 'Focus' : 'Break'
	document.body.dataset.phase = phase
	$('toggle').textContent = timer ? 'Pause' : 'Start'
	$('focus-length').textContent = lengths.focus
	$('break-length').textContent = lengths.break
	const count = done.date === today() ? done.count : 0
	$('count').textContent = `${count} focus session${count === 1 ? '' : 's'} today`
	document.title = timer ? `${$('time').textContent} · ${$('phase').textContent}` : 'Focus'
}

function chime() {
	if (!audio) return
	const start = audio.currentTime
	for (const [index, frequency] of [660, 880, 1320].entries()) {
		const oscillator = audio.createOscillator()
		const gain = audio.createGain()
		const at = start + index * 0.18
		oscillator.frequency.value = frequency
		gain.gain.setValueAtTime(0.0001, at)
		gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02)
		gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.2)
		oscillator.connect(gain).connect(audio.destination)
		oscillator.start(at)
		oscillator.stop(at + 1.3)
	}
}

function complete() {
	chime()
	if (phase === 'focus') {
		done = { date: today(), count: (done.date === today() ? done.count : 0) + 1 }
		window.store.set('done', done)
	}
	phase = phase === 'focus' ? 'break' : 'focus'
	left = lengths[phase] * 60
	end = Date.now() + left * 1000
}

function tick() {
	left = Math.max(0, Math.ceil((end - Date.now()) / 1000))
	if (left === 0) complete()
	render()
}

function start() {
	audio ??= new AudioContext()
	end = Date.now() + left * 1000
	timer = setInterval(tick, 250)
}

function pause() {
	clearInterval(timer)
	timer = null
}

$('toggle').addEventListener('click', () => {
	timer ? pause() : start()
	render()
})

$('reset').addEventListener('click', () => {
	pause()
	left = lengths[phase] * 60
	render()
})

document.querySelector('.lengths').addEventListener('click', (event) => {
	const { length, step } = event.target.dataset
	if (!length) return
	lengths[length] = Math.min(90, Math.max(1, lengths[length] + Number(step)))
	if (!timer && length === phase) left = lengths[phase] * 60
	window.store.set('lengths', lengths)
	render()
})

$('close').addEventListener('click', () => window.win?.close())

render()
Promise.all([window.store.get('lengths'), window.store.get('done')]).then(([savedLengths, savedDone]) => {
	if (savedLengths) lengths = savedLengths
	if (savedDone) done = savedDone
	if (!timer) left = lengths[phase] * 60
	render()
})
