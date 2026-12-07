const $ = (id) => document.getElementById(id)
const pad = (number) => String(number).padStart(2, '0')
const city = (zone) => zone.split('/').pop().replace(/_/g, ' ')

let started = 0
let elapsed = 0
let running = false
let frame = 0
let laps = []
let zones = [...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone, 'UTC'])]

const now = () => elapsed + (running ? performance.now() - started : 0)

function format(ms) {
	const centis = Math.floor(ms / 10)
	const seconds = Math.floor(centis / 100)
	const hours = Math.floor(seconds / 3600)
	const time = `${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}.${pad(centis % 100)}`
	return hours ? `${hours}:${time}` : time
}

function tick() {
	$('elapsed').textContent = format(now())
	if (running) frame = requestAnimationFrame(tick)
}

function renderWatch() {
	tick()
	$('toggle').textContent = running ? 'Stop' : 'Start'
	$('lap').textContent = running ? 'Lap' : 'Reset'
	$('laps').innerHTML = laps
		.map((total, index) => `<li><span>Lap ${index + 1}</span><span>${format(total - (laps[index - 1] ?? 0))}</span><span>${format(total)}</span></li>`)
		.reverse()
		.join('')
}

$('toggle').addEventListener('click', () => {
	window.sfx(running ? 'tap' : 'select')
	if (running) {
		elapsed = now()
		running = false
		cancelAnimationFrame(frame)
	} else {
		started = performance.now()
		running = true
	}
	renderWatch()
})

$('lap').addEventListener('click', () => {
	window.sfx('tap')
	if (running) {
		laps.push(now())
	} else {
		elapsed = 0
		laps = []
	}
	renderWatch()
	if (running) $('laps').firstElementChild.classList.add('flash')
})

function tickWorld() {
	const date = new Date()
	for (const item of $('zones').children) {
		const timeZone = item.dataset.zone
		item.querySelector('.time').textContent = new Intl.DateTimeFormat([], { timeZone, hour: '2-digit', minute: '2-digit' }).format(date)
		item.querySelector('.place span').textContent = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', timeZoneName: 'shortOffset' }).format(date)
	}
}

function renderWorld() {
	$('zones').innerHTML = zones
		.map((zone) => `<li data-zone="${zone}"><div class="place"><strong>${city(zone)}</strong><span></span></div><span class="time"></span><button class="remove" data-zone="${zone}" aria-label="Remove ${city(zone)}"><svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg></button></li>`)
		.join('')
	tickWorld()
}

function saveZones() {
	window.store.set('zones', zones)
	renderWorld()
}

$('zone').innerHTML = Intl.supportedValuesOf('timeZone')
	.map((zone) => `<option value="${zone}">${zone.replace(/_/g, ' ')}</option>`)
	.join('')

$('add').addEventListener('submit', (event) => {
	event.preventDefault()
	if (!zones.includes($('zone').value)) {
		zones.push($('zone').value)
		window.sfx('ok')
	}
	saveZones()
})

$('zones').addEventListener('click', (event) => {
	const button = event.target.closest('button')
	if (!button) return
	zones = zones.filter((zone) => zone !== button.dataset.zone)
	saveZones()
})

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

renderWatch()
renderWorld()
setInterval(tickWorld, 1000)
window.store.get('zones').then((saved) => {
	if (saved) zones = saved
	renderWorld()
})
