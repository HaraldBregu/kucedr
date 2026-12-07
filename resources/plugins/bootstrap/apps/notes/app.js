const $ = (id) => document.getElementById(id)
const DIR = 'notes'
const workspace = window.agent

let notes = null
let current = null
let loaded = ''
let dirty = false
let renaming = false
let timer

const label = (path) => path.split('/').pop().replace(/\.md$/, '')
const status = (message) => { $('status').textContent = message }
const guard = (action) => () => action().catch((error) => status(error.message))

const editor = window.createNoteEditor($('editor'), () => {
	dirty = true
	status('Edited')
	clearTimeout(timer)
	timer = setTimeout(guard(save), 500)
})

function when(iso) {
	if (!iso) return ''
	const date = new Date(iso)
	return date.toDateString() === new Date().toDateString()
		? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
		: date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

async function list() {
	const tree = await workspace.listWorkspaceFiles()
	const dir = tree.find((entry) => entry.type === 'directory' && entry.path === DIR)
	notes = dir
		? dir.children.filter((entry) => entry.type === 'file' && entry.name.endsWith('.md')).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
		: null
	render()
}

function render() {
	if (renaming) return
	$('list').replaceChildren(...(notes ?? []).map((note) => {
		const item = document.createElement('li')
		item.role = 'option'
		item.tabIndex = 0
		item.setAttribute('aria-selected', note.path === current)
		item.append(document.createElement('strong'), document.createElement('small'))
		item.firstChild.textContent = label(note.path)
		item.lastChild.textContent = when(note.updatedAt)
		item.onclick = () => {
			if (note.path !== current) guard(() => open(note.path))()
		}
		item.ondblclick = () => rename(item, note.path)
		item.onkeydown = (event) => {
			if (event.key === 'Enter') guard(() => open(note.path))()
		}
		return item
	}))
	$('layout').classList.toggle('blank', !current)
	editor.setEditable(!!current, false)
}

async function save() {
	clearTimeout(timer)
	if (!current || !dirty) return
	const content = editor.getMarkdown()
	dirty = false
	await workspace.writeWorkspaceFile(current, content)
	loaded = content
	status('Saved')
}

async function open(path) {
	await save()
	current = path
	loaded = path ? await workspace.readWorkspaceFile(path) : ''
	editor.commands.setContent(loaded, { contentType: 'markdown', emitUpdate: false })
	dirty = false
	status('')
	render()
	store.set('note', path)
	if (path) editor.commands.focus('start')
}

async function add() {
	if (!notes) await workspace.createWorkspaceDirectory('', DIR)
	let name = 'Untitled'
	for (let n = 2; notes?.some((note) => note.path === `${DIR}/${name}.md`); n += 1) name = `Untitled ${n}`
	const path = await workspace.createWorkspaceFile(DIR, `${name}.md`)
	await list()
	await open(path)
}

async function remove() {
	if (!current || !confirm(`Delete “${label(current)}”? This can't be undone.`)) return
	const path = current
	current = null
	dirty = false
	await workspace.deleteWorkspaceFile(path)
	await list()
	await open(notes?.[0]?.path ?? null)
}

function rename(item, path) {
	const input = document.createElement('input')
	input.value = label(path)
	input.setAttribute('aria-label', 'Note name')
	item.firstChild.replaceWith(input)
	input.select()
	renaming = true
	let done = false
	const finish = async (commit) => {
		if (done) return
		done = true
		renaming = false
		const name = input.value.trim()
		if (!commit || !name || name === label(path)) return render()
		await save()
		const renamed = await workspace.renameWorkspaceEntry(path, `${name}.md`)
		if (current === path) current = renamed
		await list()
	}
	input.onkeydown = (event) => {
		event.stopPropagation()
		if (event.key === 'Enter') guard(() => finish(true))()
		if (event.key === 'Escape') guard(() => finish(false))()
	}
	input.onblur = guard(() => finish(true))
	input.onclick = (event) => event.stopPropagation()
}

async function refresh() {
	await list()
	if (current && !notes?.some((note) => note.path === current)) return open(notes?.[0]?.path ?? null)
	if (!current || dirty || editor.isFocused) return
	const content = await workspace.readWorkspaceFile(current)
	if (content === loaded) return
	loaded = content
	editor.commands.setContent(content, { contentType: 'markdown', emitUpdate: false })
}

function sidebar(open) {
	$('layout').classList.toggle('open', open)
	$('toggle').setAttribute('aria-expanded', open)
	store.set('sidebar', open)
}

function syncTools() {
	for (const button of $('tools').querySelectorAll('[data-cmd]')) {
		const level = Number(button.dataset.level)
		button.classList.toggle('on', editor.isActive(button.dataset.active, level ? { level } : undefined))
	}
}

$('tools').addEventListener('mousedown', (event) => event.preventDefault())
$('tools').addEventListener('click', (event) => {
	const button = event.target.closest('[data-cmd]')
	if (!button) return
	const level = Number(button.dataset.level)
	editor.chain().focus()[button.dataset.cmd](level ? { level } : undefined).run()
})
editor.on('transaction', syncTools)
$('toggle').onclick = () => sidebar(!$('layout').classList.contains('open'))
$('add').onclick = guard(add)
$('create').onclick = guard(add)
$('remove').onclick = guard(remove)
addEventListener('keydown', (event) => {
	if ((event.metaKey || event.ctrlKey) && event.key === 'n') {
		event.preventDefault()
		guard(add)()
	}
})
addEventListener('beforeunload', () => {
	if (current && dirty) workspace.writeWorkspaceFile(current, editor.getMarkdown())
})
workspace.onWorkspaceChanged(guard(refresh))

guard(async () => {
	const [shown, last] = await Promise.all([store.get('sidebar'), store.get('note')])
	if (shown === false) sidebar(false)
	await list()
	await open(notes?.some((note) => note.path === last) ? last : notes?.[0]?.path ?? null)
})()
