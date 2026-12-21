(() => {
	let audio
	let muted = false
	const button = document.getElementById('mute')

	function tone(freq, dur, { type = 'sine', at = 0, to = freq, vol = 0.12 } = {}) {
		const t = audio.currentTime + at
		const osc = audio.createOscillator()
		const gain = audio.createGain()
		osc.type = type
		osc.frequency.setValueAtTime(freq, t)
		osc.frequency.exponentialRampToValueAtTime(to, t + dur)
		gain.gain.setValueAtTime(vol, t)
		gain.gain.exponentialRampToValueAtTime(0.001, t + dur)
		osc.connect(gain).connect(audio.destination)
		osc.start(t)
		osc.stop(t + dur)
	}

	const chord = (notes, step, options) => notes.forEach((freq, i) => tone(freq, 0.18, { ...options, at: i * step }))

	const sounds = {
		tap: () => tone(660, 0.04, { type: 'triangle', vol: 0.06 }),
		select: () => tone(520, 0.07, { type: 'triangle', to: 780 }),
		move: () => tone(300, 0.05, { type: 'triangle', to: 240, vol: 0.08 }),
		place: () => tone(180, 0.09, { type: 'triangle', to: 110 }),
		pop: (n = 1) => tone(440 * 2 ** (Math.min(n, 12) / 12), 0.09, { to: 880 * 2 ** (Math.min(n, 12) / 12) }),
		ok: () => chord([660, 990], 0.07, { type: 'triangle' }),
		error: () => tone(150, 0.16, { type: 'sawtooth', to: 110, vol: 0.06 }),
		win: () => chord([523, 659, 784, 1047], 0.09, { type: 'triangle', vol: 0.14 }),
		lose: () => chord([392, 330, 262, 196], 0.12, { type: 'triangle', vol: 0.12 }),
	}

	function render() {
		if (!button) return
		button.textContent = muted ? '🔇' : '🔊'
		button.setAttribute('aria-pressed', muted)
		button.setAttribute('aria-label', muted ? 'Unmute' : 'Mute')
	}

	function toggle() {
		muted = !muted
		render()
		window.store?.set('muted', muted)
	}

	window.sfx = (name, ...args) => {
		if (muted) return
		audio ??= new AudioContext()
		if (audio.state === 'suspended') audio.resume()
		sounds[name](...args)
	}

	button?.addEventListener('click', toggle)
	addEventListener('keydown', (event) => {
		if (event.key.toLowerCase() !== 'm' || event.metaKey || event.ctrlKey || event.altKey) return
		if (event.target.closest('input, textarea, select, [contenteditable]')) return
		toggle()
	})
	window.store?.get('muted').then((value) => {
		muted = value === true
		render()
	})
	render()
})()
