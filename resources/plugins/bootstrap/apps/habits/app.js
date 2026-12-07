const $ = (id) => document.getElementById(id)
const key = (date) => date.toLocaleDateString('en-CA')
const escape = (text) => text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`)

let habits = []

function lastWeek() {
	return Array.from({ length: 7 }, (_, index) => {
		const date = new Date()
		date.setDate(date.getDate() - 6 + index)
		return date
	})
}

function streak(days) {
	const done = new Set(days)
	const date = new Date()
	if (!done.has(key(date))) date.setDate(date.getDate() - 1)
	let count = 0
	while (done.has(key(date))) {
		count++
		date.setDate(date.getDate() - 1)
	}
	return count
}

function render() {
	const week = lastWeek()
	$('days').innerHTML = `<span></span>${week.map((date) => `<span>${date.toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>`).join('')}<span></span><span></span>`
	$('list').innerHTML = habits
		.map((habit) => {
			const name = escape(habit.name)
			const cells = week
				.map((date) => {
					const day = key(date)
					const label = `${name}, ${date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`
					return `<button class="day" data-id="${habit.id}" data-day="${day}" aria-pressed="${habit.days.includes(day)}" aria-label="${label}"></button>`
				})
				.join('')
			const count = streak(habit.days)
			return `<li class="grid"><span class="name" title="${name}">${name}</span>${cells}<span class="streak" aria-label="${count} day streak">${count}d</span><button class="remove" data-remove="${habit.id}" aria-label="Remove ${name}"><svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg></button></li>`
		})
		.join('')
	$('empty').hidden = habits.length > 0
}

function save() {
	window.store.set('habits', habits)
	render()
}

$('add').addEventListener('submit', (event) => {
	event.preventDefault()
	const name = $('name').value.trim()
	if (!name) return
	habits.push({ id: Date.now().toString(36), name, days: [] })
	$('name').value = ''
	window.sfx('ok')
	save()
})

$('list').addEventListener('click', (event) => {
	const button = event.target.closest('button')
	if (!button) return
	if (button.dataset.remove) {
		habits = habits.filter((habit) => habit.id !== button.dataset.remove)
		window.sfx('place')
		save()
		return
	}
	const habit = habits.find((item) => item.id === button.dataset.id)
	const { day } = button.dataset
	const ticked = !habit.days.includes(day)
	habit.days = ticked ? [...habit.days, day] : habit.days.filter((item) => item !== day)
	const count = streak(habit.days)
	window.sfx(!ticked ? 'tap' : count && count % 7 === 0 ? 'win' : 'select')
	save()
	const cell = document.querySelector(`[data-id="${habit.id}"][data-day="${day}"]`)
	cell.focus()
	if (ticked) cell.classList.add('pop')
})

$('close').addEventListener('click', () => window.win?.close())

render()
window.store.get('habits').then((saved) => {
	if (saved) habits = saved
	render()
})
