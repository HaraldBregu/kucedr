(() => {
	let started = 0
	let elapsed = 0
	let running = false
	let frame = 0
	let laps = []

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

	function render() {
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
		render()
	})

	$('lap').addEventListener('click', () => {
		window.sfx('tap')
		if (running) {
			laps.push(now())
		} else {
			elapsed = 0
			laps = []
		}
		render()
		if (running) $('laps').firstElementChild.classList.add('flash')
	})

	render()
})()
