const $ = (id) => document.getElementById(id)
const pad = (number) => String(number).padStart(2, '0')

function clock(seconds) {
	const hours = Math.floor(seconds / 3600)
	const time = `${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`
	return hours ? `${hours}:${time}` : time
}

function pulse(dial) {
	dial.classList.remove('pulse')
	void dial.offsetWidth
	dial.classList.add('pulse')
}

document.querySelector('.tabs').addEventListener('click', (event) => {
	const tab = event.target.closest('[role=tab]')
	if (!tab) return
	window.sfx('tap')
	for (const other of document.querySelectorAll('[role=tab]')) {
		other.setAttribute('aria-selected', other === tab)
		$(other.getAttribute('aria-controls')).hidden = other !== tab
	}
})
