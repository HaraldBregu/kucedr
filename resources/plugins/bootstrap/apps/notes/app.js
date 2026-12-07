const $ = (id) => document.getElementById(id)
const DIR = 'notes'
const workspace = window.agent
const text = $('text')

let notes = []
let current = null
let saved = ''
let timer

const label = (path) => path.split('/').pop().replace(/\.md$/, '')
const status = (message) => { $('status').textContent = message }

async function list() {
	const tree = await workspace.listWorkspaceFiles()
	const dir = tree.find((entry) => entry.type === 'directory' && entry.path === DIR)
	notes = dir ? dir.children.filter((entry) => entry.type === 'file' && entry.name.endsWith('.md')).map((entry) => entry.path).sort() : null
	render()
}

function render() {
	$('tabs').innerHTML = ''
	for (const path of notes ?? []) {
		const tab = document.createElement('button')
		tab.role = 'tab'
		tab.textContent = label(path)
		tab.title = label(path)
		tab.setAttribute('aria-selected', path === current)
		tab.onclick = () => {
			sfx('tap')
			open(path)
		}
		$('tabs').append(tab)
	}
	text.disabled = !current
	text.placeholder = current ? 'Write something…' : 'Press + to start a note'
	$('remove').hidden = !current
}

async function save() {
	clearTimeout(timer)
	if (!current || text.value === saved) return
	const content = text.value
	await workspace.writeWorkspaceFile(current, content)
	saved = content
	status('Saved')
	flash()
}

async function open(path) {
	await save()
	current = path
	saved = path ? await workspace.readWorkspaceFile(path) : ''
	text.value = saved
	status(path ? `${DIR}/${label(path)}.md` : '')
	render()
	if (path) text.focus()
}

async function add() {
	if (!notes) await workspace.createWorkspaceDirectory('', DIR)
	let n = 1
	while (notes?.includes(`${DIR}/Note ${n}.md`)) n += 1
	const path = await workspace.createWorkspaceFile(DIR, `Note ${n}.md`)
	sfx('ok')
	await list()
	await open(path)
}

async function remove() {
	const path = current
	current = null
	saved = ''
	await workspace.deleteWorkspaceFile(path)
	sfx('place')
	await list()
	await open(notes?.[0] ?? null)
}

async function refresh() {
	await list()
	if (!notes?.includes(current)) return open(notes?.[0] ?? null)
	if (text.value !== saved || document.activeElement === text) return
	const content = await workspace.readWorkspaceFile(current)
	if (content !== saved) text.value = saved = content
}

function flash() {
	$('status').classList.remove('flash')
	void $('status').offsetWidth
	$('status').classList.add('flash')
}

const guard = (action) => () => action().catch((error) => {
	sfx('error')
	status(error.message)
})

text.addEventListener('input', () => {
	status('Editing…')
	clearTimeout(timer)
	timer = setTimeout(guard(save), 400)
})
text.addEventListener('blur', guard(save))
$('add').onclick = guard(add)
$('remove').onclick = guard(remove)
$('close').onclick = () => guard(save)().finally(() => window.win?.close())
workspace.onWorkspaceChanged(guard(refresh))

guard(async () => {
	await list()
	await open(notes?.[0] ?? null)
})()
