(() => {
	const fields = ['timer-h', 'timer-m', 'timer-s'].map($)

	let total = 0
	let left = 0
	let end = 0
	let timer = null

	function render() {
		const started = total > 0
		$('timer-set').hidden = started
		$('timer-time').hidden = !started
		$('timer-time').textContent = clock(left)
		$('timer-arc').style.strokeDasharray = `${started ? (1 - left / total) * 100 : 0} 100`
		$('timer-toggle').textContent = timer ? 'Pause' : started ? 'Resume' : 'Start'
	}

	function stop() {
		clearInterval(timer)
		timer = null
	}

	function tick() {
		left = Math.max(0, Math.ceil((end - Date.now()) / 1000))
		if (left === 0) {
			stop()
			total = 0
			window.sfx('win')
			pulse($('timer-dial'))
		}
		render()
	}

	$('timer-toggle').addEventListener('click', () => {
		if (timer) {
			window.sfx('tap')
			stop()
			return render()
		}
		if (!total) {
			const [h, m, s] = fields.map((field) => Math.max(0, Math.floor(Number(field.value)) || 0))
			left = total = h * 3600 + m * 60 + s
			if (!total) return window.sfx('error')
			window.store.set('timer', [h, m, s])
		}
		window.sfx('select')
		end = Date.now() + left * 1000
		timer = setInterval(tick, 250)
		render()
	})

	$('timer-reset').addEventListener('click', () => {
		window.sfx('tap')
		stop()
		total = 0
		render()
	})

	render()
	window.store.get('timer').then((saved) => {
		saved?.forEach((value, index) => (fields[index].value = pad(value)))
	})
	for (const field of fields) field.addEventListener('change', () => (field.value = pad(Math.max(0, Math.floor(Number(field.value)) || 0))))
})()
