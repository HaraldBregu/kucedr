(() => {
	const city = (zone) => zone.split('/').pop().replace(/_/g, ' ')

	let zones = [...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone, 'UTC'])]

	function tick() {
		const date = new Date()
		for (const item of $('zones').children) {
			const timeZone = item.dataset.zone
			item.querySelector('.time').textContent = new Intl.DateTimeFormat([], { timeZone, hour: '2-digit', minute: '2-digit' }).format(date)
			item.querySelector('.place span').textContent = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', timeZoneName: 'shortOffset' }).format(date)
		}
	}

	function render() {
		$('zones').innerHTML = zones
			.map((zone) => `<li data-zone="${zone}"><div class="place"><strong>${city(zone)}</strong><span></span></div><span class="time"></span><button class="remove" data-zone="${zone}" aria-label="Remove ${city(zone)}"><svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg></button></li>`)
			.join('')
		tick()
	}

	function save() {
		window.store.set('zones', zones)
		render()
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
		save()
	})

	$('zones').addEventListener('click', (event) => {
		const button = event.target.closest('button')
		if (!button) return
		zones = zones.filter((zone) => zone !== button.dataset.zone)
		save()
	})

	render()
	setInterval(tick, 1000)
	window.store.get('zones').then((saved) => {
		if (saved) zones = saved
		render()
	})
})()
