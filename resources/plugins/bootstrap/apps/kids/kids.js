const lang = new URLSearchParams(location.hash.slice(1)).get('lang') === 'it' ? 'it' : 'en'
const PRAISE = { en: ['Great job!', 'Super!', 'Well done!'], it: ['Bravo!', 'Fantastico!', 'Ottimo!'] }

document.documentElement.lang = lang

function say(text) {
	if (!window.speechSynthesis || !text || document.getElementById('mute')?.getAttribute('aria-pressed') === 'true') return
	speechSynthesis.cancel()
	const utterance = new SpeechSynthesisUtterance(text)
	utterance.lang = lang === 'it' ? 'it-IT' : 'en-US'
	utterance.voice = speechSynthesis.getVoices().find((voice) => voice.lang.startsWith(lang)) ?? null
	utterance.rate = 0.85
	speechSynthesis.speak(utterance)
}

const praise = () => PRAISE[lang][Math.floor(Math.random() * PRAISE[lang].length)]
const home = () => { location.href = `../../index.html#lang=${lang}` }

document.getElementById('home')?.addEventListener('click', home)
addEventListener('keydown', (event) => {
	if (event.key === 'Escape') home()
})
