const $ = (id) => document.getElementById(id)
const workspace = window.agent
const FOLDER_ICON = '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'

let folder = null
let notes = []
let current = null
let loaded = ''
let dirty = false
let renaming = false
let timer

const label = (path) => path.split('/').pop().replace(/\.md$/, '')
const status = (message) => { $('status').textContent = message }
const guard = (action) => () => action().catch((error) => status(error.message))

const bubble = $('bubble')
const editor = window.createNoteEditor($('editor'), bubble, () => {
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

const directories = (entries) => entries.filter((entry) => entry.type === 'directory' && !entry.name.startsWith('.')).flatMap((entry) => [entry, ...directories(entry.children ?? [])])

async function list() {
	const dir = directories(await workspace.listWorkspaceFiles()).find((entry) => entry.path === folder)
	if (!dir) return setup()
	notes = dir.children.filter((entry) => entry.type === 'file' && entry.name.endsWith('.md')).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
	render()
}

async function setup() {
	await save()
	const all = directories(await workspace.listWorkspaceFiles())
	$('folders').replaceChildren(...all.map((entry) => {
		const item = document.createElement('li')
		item.role = 'option'
		item.tabIndex = 0
		item.style.paddingLeft = `${10 + 16 * (entry.path.split('/').length - 1)}px`
		item.innerHTML = FOLDER_ICON
		item.append(entry.name)
		item.onclick = guard(() => choose(entry.path))
		item.onkeydown = (event) => {
			if (event.key === 'Enter') guard(() => choose(entry.path))()
		}
		return item
	}))
	if (!all.length) $('folders').innerHTML = '<li class="none">No folders yet. Create one below.</li>'
	$('cancel').hidden = !folder || !all.some((entry) => entry.path === folder)
	$('setup').hidden = false
}

async function choose(path) {
	folder = path
	store.set('folder', path)
	$('setup').hidden = true
	$('folder-label').textContent = path
	current = null
	await list()
	await open(notes[0]?.path ?? null)
}

function render() {
	if (renaming) return
	$('list').replaceChildren(...notes.map((note) => {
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
	if (!folder) return
	let name = 'Untitled'
	for (let n = 2; notes.some((note) => note.path === `${folder}/${name}.md`); n += 1) name = `Untitled ${n}`
	const path = await workspace.createWorkspaceFile(folder, `${name}.md`)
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
	await open(notes[0]?.path ?? null)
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
	if (!$('setup').hidden) return setup()
	await list()
	if (!$('setup').hidden) return
	if (current && !notes.some((note) => note.path === current)) return open(notes[0]?.path ?? null)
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
	for (const button of bubble.querySelectorAll('[data-cmd]')) {
		const level = Number(button.dataset.level)
		button.classList.toggle('on', editor.isActive(button.dataset.active, level ? { level } : undefined))
	}
}

bubble.addEventListener('mousedown', (event) => event.preventDefault())
bubble.addEventListener('click', (event) => {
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
$('folder').onclick = guard(setup)
$('cancel').onclick = () => { $('setup').hidden = true }
$('new-folder').onsubmit = (event) => {
	event.preventDefault()
	const name = $('folder-name').value.trim()
	if (name) guard(async () => choose(await workspace.createWorkspaceDirectory('', name)))()
}
addEventListener('keydown', (event) => {
	if ((event.metaKey || event.ctrlKey) && event.key === 'n' && $('setup').hidden) {
		event.preventDefault()
		guard(add)()
	}
})
addEventListener('beforeunload', () => {
	if (current && dirty) workspace.writeWorkspaceFile(current, editor.getMarkdown())
})
workspace.onWorkspaceChanged(guard(refresh))

guard(async () => {
	const [shown, saved, last] = await Promise.all([store.get('sidebar'), store.get('folder'), store.get('note')])
	if (shown === false) sidebar(false)
	if (!saved) return setup()
	folder = saved
	$('folder-label').textContent = saved
	await list()
	if ($('setup').hidden) await open(notes.some((note) => note.path === last) ? last : notes[0]?.path ?? null)
})()
