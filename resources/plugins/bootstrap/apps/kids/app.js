const GAMES = {
	count: { en: 'Count', it: 'Conta' },
	letters: { en: 'Letters', it: 'Lettere' },
	pairs: { en: 'Pairs', it: 'Coppie' },
	shapes: { en: 'Shapes', it: 'Forme' },
	paint: { en: 'Paint', it: 'Disegna' },
	pattern: { en: 'Patterns', it: 'Sequenze' },
}

const hashLang = new URLSearchParams(location.hash.slice(1)).get('lang')
let lang = hashLang ?? (navigator.language.startsWith('it') ? 'it' : 'en')

function render() {
	document.documentElement.lang = lang
	for (const button of document.querySelectorAll('[data-lang]')) button.setAttribute('aria-checked', button.dataset.lang === lang)
	document.getElementById('games').replaceChildren(...Object.entries(GAMES).map(([id, names]) => {
		const link = document.createElement('a')
		link.href = `games/${id}/index.html#lang=${lang}`
		link.innerHTML = `<img src="games/${id}/icon.svg" alt="">${names[lang]}`
		link.onclick = () => sfx('select')
		return link
	}))
}

document.querySelector('.langs').addEventListener('click', (event) => {
	const next = event.target.closest('[data-lang]')?.dataset.lang
	if (!next || next === lang) return
	lang = next
	sfx('tap')
	store.set('lang', lang)
	render()
})
document.getElementById('close').onclick = () => window.win?.close()

render()
if (!hashLang) store.get('lang').then((saved) => {
	if (saved !== 'it' && saved !== 'en') return
	lang = saved
	render()
})
