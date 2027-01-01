import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { ChevronRight, Cpu, Folder, ImageUp, Library, ListTodo, Loader2, Mic, Network, Pencil, Play, Plus, Power, Puzzle, Shield, Sparkles, Wrench, X } from '@kucedr/icons';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';
import {
	BOT_DESCRIPTION_MAX,
	BOT_DETAIL_MAX,
	BOT_NAME_MAX,
	BOT_PICTURE,
	type Bot,
	type BotAvatar,
	type BotChange,
	type BotInput,
	type BotTaskInput,
} from '@shared/bot';
import { taskPaused } from '@shared/bot_paused';
import { withNeeds } from '@shared/bot_needs';
import { botSkills } from '@shared/bot_skills';
import { mergeTasks } from '@shared/bot_tasks';
import { BOT_ALWAYS_TOOLS, BOT_DEFAULT_TOOLS, BOT_TOOL_IDS, botTools } from '@shared/bot_tools';
import { botIds } from '@shared/bot_ids';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { avatarPrompt } from '@/components/app/bots/prompt';
import { avatarStyles, collections } from '@/components/app/bots/styles';
import { ModelProviderSelect } from '@/components/model-provider-select';
import { PromptFolders } from '@/components/prompt-folders';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { loadable } from '@/lib/loadable';
import { cn } from '@/lib/utils';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { modelGroups, type ModelGroup } from '../groups';
import { effortLevels } from '../effort/levels';
import type { ModelReasoningEffort } from '@shared/agent_types';
import type { LibraryFile } from '@shared/library_types';
import type { SkillInfo } from '@shared/skills_types';
import { libraryFileUrl } from '@/pages/library/url';
import { MediaModel } from '../../workspace/MediaModel';
import { useAgents } from './agents';
import { Picker, type PickerGroup } from './Picker';
import { BOT_TOOL_GROUPS } from './tools';
import { mcpGroups } from './servers';
import { BotMemory } from './Memory';
import { Description } from './Description';
import { BotRow } from './Row';
import { BotSection } from './Section';
import { BotTaskRow } from './Task';
import { confirmTask } from './confirmTask';
import { openTaskMenu } from './taskMenu';
import { openTasksMenu } from './tasksMenu';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';
import { mapTriggers } from '@shared/triggers/map';
import { DEFAULT_WORKSPACE, type WorkspaceInfo } from '@shared/workspaces_types';

// A saved list as the one-function tools the editor shows: a main tool id gives way to its functions.
const functions = (ids?: readonly string[]): string[] => botIds(ids).filter((id) => botIds([id]).length === 1);

const randomAvatar = (): BotAvatar => {
	const styles = avatarStyles();
	return styles[Math.floor(Math.random() * styles.length)];
};

const ENGINE: BotChange['fields'] = ['model', 'effort', 'voice'];

// A change apart, as each field and each task can be refused; the model goes with its effort and voice.
const parts = ({ fields, tasks = [] }: BotChange): BotChange[] =>
	[
		{ fields: fields.filter((field) => ENGINE.includes(field)) },
		...fields.filter((field) => !ENGINE.includes(field)).map((field) => ({ fields: [field] })),
		...tasks.map((id) => ({ fields: [], tasks: [id] })),
	].filter((part) => part.fields.length > 0 || 'tasks' in part);

// Creates a bot, or edits one when bot is given, or creates a copy of from; inline, the form sits in the page instead of a dialog
// and every change to the bot is saved as it is made.
export function BotEdit({
	open,
	bot,
	runs = bot?.runs,
	from,
	workspace,
	inline,
	page: only,
	onBack,
	onOpenChange,
	onSaved,
	onRefused,
	toolbar,
	top,
	children,
}: {
	readonly open: boolean;
	readonly bot?: Bot;
	readonly runs?: Bot['runs'];
	readonly from?: Bot;
	readonly workspace?: Pick<WorkspaceInfo, 'id' | 'folder'>;
	readonly inline?: boolean;
	// Inline, the page that is all that is shown, name and description or a background task's; onBack leaves it.
	readonly page?: 'about' | { readonly task: string };
	readonly onBack?: () => void;
	readonly onOpenChange?: (open: boolean) => void;
	readonly onSaved: (bot: Bot, created: boolean) => void;
	// Inline, why a change saved as the form closed was refused, with the bot's name, since the form is gone by then.
	readonly onRefused?: (reason: string) => void;
	// Inline, shown in the top bar.
	readonly toolbar?: ReactNode;
	// Shown before the settings.
	readonly top?: ReactNode;
	// Shown at the end of the form.
	readonly children?: ReactNode;
}): ReactElement {
	const { t } = useTranslation();
	const { confirm, dialog } = useConfirmation();
	const [avatar, setAvatar] = useState<BotAvatar>();
	const [collection, setCollection] = useState('bots');
	const choices = useMemo(() => avatarStyles(collection), [collection]);
	const [look, setLook] = useState('');
	// The pictures in the library, read when the select opens.
	const [pictures, setPictures] = useState<LibraryFile[]>([]);
	const [name, setName] = useState('');
	const [detail, setDetail] = useState('');
	const [description, setDescription] = useState('');
	const [model, setModel] = useState({ providerId: '', modelId: '' });
	const [chosen, setChosen] = useState(false);
	const [effort, setEffort] = useState<ModelReasoningEffort>();
	// The speech-to-text model for dictation in the bot's chats; an empty model is the one in Settings.
	const [transcription, setTranscription] = useState({ providerId: '', modelId: '' });
	// The folder the bot works in; empty is the workspace files.
	const [folder, setFolder] = useState('');
	const [disabled, setDisabled] = useState(false);
	const [tools, setTools] = useState<string[]>([]);
	const [toolsAsk, setToolsAsk] = useState<string[]>([]);
	const [mcp, setMcp] = useState<string[]>([]);
	const [servers, setServers] = useState<PickerGroup[]>([]);
	const [skills, setSkills] = useState<readonly string[]>();
	// Every task in the form has an id, so rows keep their place; a copied bot's tasks get new ones.
	const [tasks, setTasks] = useState<BotTaskInput[]>([]);
	// The background task being written in the add modal.
	const [draft, setDraft] = useState<BotTaskInput>();
	// The other bots of the workspace, which a background task can wait for.
	const [others, setOthers] = useState<Bot[]>([]);
	// Inline, the page shown in place of the settings, named in the breadcrumb; { task } is a saved background task's page.
	const [page, setPage] = useState<'task' | 'about' | { readonly task: string } | undefined>(only);
	// The background task started with Run now and when, until a run of it after that is recorded.
	const [run, setRun] = useState<{ readonly task: string; readonly since: number }>();
	const [installed, setInstalled] = useState<SkillInfo[]>([]);
	const [saving, setSaving] = useState(false);
	const [drawing, setDrawing] = useState(false);
	const [error, setError] = useState('');
	const [groups, setGroups] = useState<ModelGroup[]>([]);
	// The coding agents a background task can run on, with the models they can run; one that is not signed in has none.
	const [asked, setAsked] = useState(0);
	const { agents, loading } = useAgents(open, asked ? undefined : '', asked);
	const ask = (): void => setAsked((count) => (count && loading ? count : count + 1));
	// Inline, a change waits a moment and then saves the bot; the bot it saved does not reload the form.
	const live = Boolean(inline && bot);
	const [changed, setChanged] = useState(0);
	const own = useRef<Bot>(undefined);
	const pending = useRef({ fields: new Set<BotChange['fields'][number]>(), tasks: new Set<string>() });
	const flush = useRef<() => void>(undefined);
	const closed = useRef(false);
	// Goes up each time the dialog opens or closes, so a picture for a form no longer shown is dropped.
	const opening = useRef(0);
	const touch = (fields: BotChange['fields'], ids: readonly (string | undefined)[] = []): void => {
		if (!live) return;
		for (const field of fields) pending.current.fields.add(field);
		for (const id of ids) if (id) pending.current.tasks.add(id);
		setChanged((count) => count + 1);
	};

	useEffect(() => {
		if (!open || (bot && bot === own.current)) return;
		const source = bot ?? from;
		const { fields, tasks: ids } = pending.current;
		const free = (field: BotChange['fields'][number]): boolean => !fields.has(field);
		if (free('avatar')) setAvatar(source?.avatar ?? randomAvatar());
		if (free('name')) setName(bot?.name ?? (from ? i18next.t('bots.copyName', { name: from.name, defaultValue: '{{name}} copy' }).slice(0, BOT_NAME_MAX) : ''));
		if (free('detail')) setDetail(source?.detail ?? '');
		if (free('description')) setDescription(source?.description ?? '');
		if (free('transcription')) setTranscription(source?.transcription ?? { providerId: '', modelId: '' });
		if (free('folder')) setFolder(source?.folder ?? '');
		if (free('disabled')) setDisabled(Boolean(source?.disabled));
		if (free('tools')) setTools(source ? botTools(source) : [...BOT_DEFAULT_TOOLS]);
		if (free('toolsAsk')) setToolsAsk(functions(source?.toolsAsk));
		if (free('mcp')) setMcp([...(source?.mcp ?? [])]);
		void mcpGroups()
			.then(setServers)
			.catch(() => setServers([]));
		// A copied task that waits for another task of the bot waits for that one's copy.
		const copies = new Map(bot ? [] : source?.tasks?.map((task) => [task.id, crypto.randomUUID()] as const));
		const listed = (source?.tasks ?? []).map((task) => ({
			...mapTriggers(task, (trigger) => (trigger.kind === 'task' ? { ...trigger, task: copies.get(trigger.task) ?? trigger.task } : trigger)),
			id: copies.get(task.id) ?? task.id,
		}));
		setTasks((current) => mergeTasks(listed, current, [...ids]));
		if (free('skills')) setSkills(source ? botSkills(source) : []);
		void window.skills
			.list()
			.then((items) => setInstalled(loadable(items).filter((skill, index, all) => all.findIndex((other) => other.name === skill.name) === index)))
			.catch(() => setInstalled([]));
		setError('');
		void (window.provider?.list('models').catch(() => []) ?? Promise.resolve([]))
			.then((configured) => modelGroups(configured.find((provider) => provider.id === CUSTOM_PROVIDER_ID)))
			.then(setGroups)
			.catch(() => setGroups(providerIdsFor('llm').map((id) => ({ id, models: providerModels(id, 'llm') }))));
		if (free('effort')) setEffort(source?.effort);
		if (!free('model')) return;
		setChosen(Boolean(source?.model));
		if (source?.model) setModel(source.model);
		else
			void Promise.all([window.agent.getProvider(), window.agent.getModelId()])
				.then(([provider, modelId]) => setModel({ providerId: provider?.id ?? '', modelId: modelId ?? '' }))
				.catch(() => undefined);
	}, [open, bot, from]);
	const space = workspace?.id;
	useEffect(() => {
		if (!open) return;
		void (space ? window.bots.all().then((all) => all.map((item) => item.bot).filter((item) => (item.workspace ?? DEFAULT_WORKSPACE) === space)) : window.bots.list())
			.then((list) => setOthers(list.filter((item) => item.id !== bot?.id)))
			.catch(() => setOthers([]));
	}, [open, bot, space]);
	useEffect(() => {
		if (!run || !bot) return;
		const check = (): void =>
			void window.bots
				.list()
				.then((list) => {
					const runs = list.find((item) => item.id === bot.id)?.runs ?? [];
					if (runs.some((item) => item.task === run.task && Date.parse(item.at) >= run.since)) setRun(undefined);
				})
				.catch(() => undefined);
		return window.agent.onSessionsChanged(check);
	}, [run, bot]);
	useEffect(() => {
		opening.current += 1;
		setAsked(0);
		setDrawing(false);
		setLook('');
	}, [open]);

	const picture = (file: string): void => {
		const next = { ...(avatar ?? randomAvatar()), file };
		if (closed.current && bot) void window.bots.update(bot.id, { ...bot, avatar: next }, { fields: ['avatar'] }).catch(() => undefined);
		else pick(next);
	};
	const upload = (): void => {
		const started = opening.current;
		setError('');
		void window.library
			.select()
			.then((files) => {
				const file = files?.find((entry) => BOT_PICTURE.test(entry.name))?.path;
				if (file && opening.current === started) picture(file);
			})
			.catch((reason: unknown) => opening.current === started && setError(reason instanceof Error ? reason.message : String(reason)));
	};
	// The coding agents a task can run on: signed in, or the one it runs on already.
	const offered = (used?: string) => agents.filter((group) => group.models.length > 0 || group.id === used);
	const efforts = effortLevels(groups, model.providerId, model.modelId);
	// Every speech-to-text model, each provider with the choice to go back to the one in Settings.
	const speech = providerIdsFor('speech-to-text').map((id) => ({ id, models: [{ id: '', name: t('bots.harnessModel', 'Default') }, ...providerModels(id, 'speech-to-text')] }));
	const on = (id: string): boolean => tools.includes(id);
	// Picking a tool picks the functions it needs too; one switched off by hand stays off.
	const toggle = (ids: readonly string[], enabled: boolean): void =>
		setTools((current) => (enabled ? [...new Set([...current, ...withNeeds(ids)])] : current.filter((id) => !ids.includes(id))));
	// Uses the image model picked in the editor; without one the app's default image model draws it.
	const draw = (): void => {
		const started = opening.current;
		setDrawing(true);
		setError('');
		void window.app
			.getWorkspaceImageModel()
			.then(({ providerId, modelId }) =>
				window.models.image.createImage({
					prompt: avatarPrompt({ name, detail, description, character: look }),
					...(providerId && modelId ? { providerId, modelId } : {}),
				})
			)
			.then((result) => {
				if (!result.path) throw new Error(t('bots.imageNotSaved', 'Unable to save the generated image.'));
				if (opening.current === started) picture(result.path);
			})
			.catch((reason: unknown) => opening.current === started && setError(reason instanceof Error ? reason.message : String(reason)))
			.finally(() => opening.current === started && setDrawing(false));
	};
	const save = (): void => {
		const named = name.trim();
		if (!avatar || (!named && !live)) return;
		const { fields, tasks: ids } = pending.current;
		const change: BotChange = { fields: [...fields].filter((field) => named || field !== 'name'), tasks: [...ids] };
		pending.current = { fields: new Set(named || !fields.has('name') ? [] : ['name']), tasks: new Set() };
		const input: BotInput = {
			name: named,
			detail: detail.trim(),
			description,
			avatar,
			...(model.providerId && model.modelId && (chosen || !live) ? { model } : {}),
			...(effort && (efforts.levels.includes(effort) || !groups.find((group) => group.id === model.providerId)?.models.some((item) => item.id === model.modelId)) ? { effort } : {}),
			...(transcription.providerId && transcription.modelId ? { transcription } : {}),
			...(folder ? { folder } : {}),
			...(skills ? { skills } : {}),
			...((bot ?? from)?.online ? { online: true } : {}),
			...(disabled ? { disabled: true } : {}),
			tools,
			toolsAsk: toolsAsk.filter((id) => on(id) || !BOT_TOOL_IDS.includes(id)),
			mcp,
			tasks,
		};
		const send = (part?: BotChange): Promise<Bot> => (bot ? window.bots.update(bot.id, input, part) : window.bots.create(input, space));
		const keep = (part: BotChange, reason: unknown): undefined => {
			for (const field of part.fields) pending.current.fields.add(field);
			for (const id of part.tasks ?? []) pending.current.tasks.add(id);
			const message = reason instanceof Error ? reason.message : String(reason);
			setError(message);
			if (closed.current && bot) onRefused?.(`${bot.name}: ${message}`);
		};
		setSaving(true);
		setError('');
		void send(live ? change : undefined)
			.catch(async (reason: unknown) => {
				// What is refused, such as a task not filled in yet, waits for the next change; the rest is saved without it.
				const rest = live ? parts(change) : [];
				if (rest.length < 2) return keep(change, reason);
				const sent = await Promise.all(rest.map((part) => send(part).catch((refused: unknown) => keep(part, refused))));
				return sent.findLast(Boolean);
			})
			.then((saved) => {
				if (!saved) return;
				if (live) {
					own.current = saved;
					setTasks((current) =>
						current.map((task) => {
							const stored = saved.tasks?.find((item) => item.id === task.id);
							if (!stored) return task;
							// The app's own: a task that no longer starts by itself is not paused any more.
							const { paused: _paused, ...rest } = task;
							return { ...rest, ...(stored.hook ? { hook: stored.hook } : {}), ...(stored.paused ? { paused: true } : {}) };
						})
					);
				}
				onSaved(saved, !bot);
			})
			.finally(() => setSaving(false));
	};

	// The save of the render that made the change, so a change made just before another bot opens goes to its own bot.
	useEffect(() => {
		if (!changed) return;
		flush.current = () => {
			flush.current = undefined;
			save();
		};
		const timer = setTimeout(() => flush.current?.(), 400);
		return () => clearTimeout(timer);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [changed]);
	useEffect(() => {
		const leave = (): void => flush.current?.();
		closed.current = false;
		window.addEventListener('beforeunload', leave);
		return () => {
			closed.current = true;
			window.removeEventListener('beforeunload', leave);
			leave();
		};
	}, []);
	// After the effect above, so a change made while leaving is saved when the form goes.
	useEffect(() => {
		if (!page) onBack?.();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [page]);
	const pick = (next: BotAvatar): void => {
		setAvatar(next);
		touch(['avatar']);
	};
	const addTask = (task: BotTaskInput): void => {
		setTasks([...tasks, task]);
		setDraft(undefined);
		setPage(undefined);
		touch([], [task.id]);
	};
	const changeTask = (next: BotTaskInput): void => {
		setTasks((current) => current.map((item) => (item.id === next.id ? next : item)));
		touch([], [next.id]);
	};
	const removeTask = (id?: string): void => {
		setTasks((current) =>
			current
				.filter((item) => item.id !== id)
				// A task that waited for it no longer does, as it is saved.
				.map((item) => mapTriggers(item, (trigger) => (trigger.kind === 'task' && trigger.task === id ? undefined : trigger)))
		);
		touch([], [id]);
	};
	const pauseTask = (id: string, paused: boolean): void => {
		if (!bot) return;
		setError('');
		void window.bots.pause(bot.id, paused, { task: id }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};
	const runTask = (id?: string): void => {
		if (!bot || !id || run?.task === id) return;
		void confirmTask('run', t, confirm).then((confirmed) => {
			if (!confirmed) return;
			setError('');
			setRun({ task: id, since: Date.now() });
			void window.bots.run(bot.id, id).catch((reason: unknown) => {
				setRun(undefined);
				setError(reason instanceof Error ? reason.message : String(reason));
			});
		});
	};
	const discardTask = (id?: string): void =>
		void confirmTask('remove', t, confirm).then((confirmed) => {
			if (!confirmed) return;
			removeTask(id);
			setPage(undefined);
		});
	const opened = typeof page === 'object' ? tasks.find((task) => task.id === page.task) : undefined;
	const ownHint = t('bots.ownHint', 'Work the bot does by itself in a chat of its own, on a schedule, on a trigger or when you start it. You can read that chat but not write in it.');
	const addButton = (
		<Button type="button" disabled={!draft?.text.trim()} onClick={() => draft && addTask(draft)}>
			{t('bots.addTaskConfirm', 'Add task')}
		</Button>
	);
	const newTask = (): void => {
		setDraft({ id: crypto.randomUUID(), text: '' });
		if (inline) setPage('task');
	};
	const tasksMenu = (event: MouseEvent): void => {
		event.preventDefault();
		openTasksMenu({
			count: tasks.length,
			canRun: Boolean(bot),
			t,
			onNew: newTask,
			onRunAll: () =>
				void confirm({
					title: t('bots.runAll', 'Run all now'),
					description: t('bots.confirmRunAll', { count: tasks.length, defaultValue: 'Run all {{count}} background tasks now?' }),
					confirmLabel: t('bots.run', 'Run'),
					confirmVariant: 'default',
				}).then((confirmed) => {
					if (!confirmed) return;
					setError('');
					for (const task of tasks)
						if (bot && task.id) void window.bots.run(bot.id, task.id).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
				}),
			onDeleteAll: () =>
				void confirm({
					title: t('bots.removeAllTasks', 'Remove all tasks'),
					description: t('bots.confirmRemoveAllTasks', { count: tasks.length, defaultValue: 'Remove all {{count}} background tasks? They will no longer run.' }),
					confirmLabel: t('common.remove', 'Remove'),
				}).then((confirmed) => {
					if (!confirmed) return;
					setTasks([]);
					touch([], tasks.map((task) => task.id));
				}),
		});
	};
	const addRow = (
		<BotRow icon={tasks.length ? undefined : ListTodo} title={t('bots.addTask', 'Add a background task')} onClick={newTask}>
			{tasks.length ? <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
		</BotRow>
	);
	const unnamed = live && !name.trim();
	// Inline the fields have their labels over them; in the dialog the placeholders say what they are.
	const label = cn(!inline && 'sr-only');
	const about = (
		<>
			<div className="grid gap-1.5">
				<Label htmlFor="bot-name" className={label}>{t('bots.name', 'Name')}</Label>
				<Input
					id="bot-name"
					autoFocus
					value={name}
					maxLength={BOT_NAME_MAX}
					aria-invalid={unnamed}
					aria-describedby={unnamed ? 'bot-name-error' : undefined}
					onChange={(event) => {
						setName(event.target.value);
						touch(['name']);
					}}
					placeholder={t('bots.namePlaceholder', 'Researcher')}
					className="h-9 min-w-0 rounded-lg bg-transparent px-2.5 text-base font-medium focus-visible:outline-none! disabled:border-0 disabled:px-0 md:text-base dark:bg-input/30 dark:disabled:bg-transparent"
				/>
				{unnamed && (
					<p id="bot-name-error" role="alert" className="px-2.5 text-sm text-destructive">
						{t('bots.nameMissing', { name: bot?.name, defaultValue: 'A bot needs a name. Until you type one, it stays {{name}}.' })}
					</p>
				)}
			</div>
			<div className="grid gap-1.5">
				<Label htmlFor="bot-detail" className={label}>{t('bots.detail', 'Detail')}</Label>
				<Input
					id="bot-detail"
					value={detail}
					maxLength={BOT_DETAIL_MAX}
					onChange={(event) => {
						setDetail(event.target.value);
						touch(['detail']);
					}}
					placeholder={t('bots.detailPlaceholder', 'Its specialization, such as Developer or Social media')}
					className={cn('h-8 min-w-0 rounded-lg bg-transparent px-2.5 text-sm focus-visible:outline-none! dark:bg-input/30', !inline && 'text-muted-foreground')}
				/>
			</div>
			<div className="grid gap-1.5">
				<Label htmlFor="bot-description" className={label}>{t('bots.prompt', 'What it does')}</Label>
				<PromptFolders
					value={description}
					onValueChange={(next) => {
						setDescription(next);
						touch(['description']);
					}}
				>
					<Textarea
						id="bot-description"
						value={description}
						maxLength={BOT_DESCRIPTION_MAX}
						onChange={(event) => {
							setDescription(event.target.value);
							touch(['description']);
						}}
						placeholder={t('bots.aboutPlaceholder', 'Reads the news every morning and writes a short brief.')}
						className={cn('focus-visible:outline-none! focus-visible:border-input focus-visible:ring-0', inline ? 'min-h-32' : 'min-h-16')}
					/>
				</PromptFolders>
			</div>
		</>
	);
	const modelButton = inline
		? 'h-8 min-w-0 max-w-full gap-1.5 px-2 text-sm font-normal text-muted-foreground hover:text-foreground @[320px]:max-w-[55%]'
		: 'h-8 max-w-56 gap-1.5 px-2 text-sm font-normal text-muted-foreground shadow-none hover:text-foreground [&>svg:last-child]:hidden';
	const settings = (
		<div className={inline ? '@container' : 'shrink-0 overflow-hidden rounded-xl bg-muted/50'}>
			<BotRow stack={inline} icon={Cpu} title={t('bots.model', 'Model')}>
				<ModelProviderSelect
					idPrefix="bot"
					providerGroups={groups}
					providerId={model.providerId}
					modelId={model.modelId}
					onChange={(providerId, modelId) => {
						touch(ENGINE);
						setChosen(true);
						setModel({ providerId, modelId });
					}}
					disabled={groups.length === 0}
					inline
					compactPopover
					effortLevels={efforts.levels}
					effort={effort && efforts.levels.includes(effort) ? effort : undefined}
					defaultEffort={efforts.fallback}
					onEffortChange={(next) => {
						setEffort(next);
						touch(['effort']);
					}}
					showFieldLabel={false}
					buttonClassName={modelButton}
					labels={{ label: t('bots.model', 'Model') }}
				/>
			</BotRow>
			<BotRow stack={inline} icon={Mic} title={<span title={t('bots.transcriptionHint', "Writes down what you dictate in the bot's chats.")}>{t('bots.transcription', 'Transcription model')}</span>}>
				<ModelProviderSelect
					idPrefix="bot-transcription"
					providerGroups={speech}
					providerId={transcription.providerId}
					modelId={transcription.modelId}
					onChange={(providerId, modelId) => {
						setTranscription({ providerId, modelId });
						touch(['transcription']);
					}}
					disabled={speech.length === 0}
					inline
					compactPopover
					showFieldLabel={false}
					buttonClassName={modelButton}
					labels={{ label: t('bots.transcription', 'Transcription model'), placeholder: t('bots.harnessModel', 'Default') }}
				/>
			</BotRow>
			<BotRow stack={inline} icon={Folder} title={<span title={t('bots.folderHint', 'The folder the bot works in. Without one it works in the workspace files.')}>{t('bots.folder', 'Folder')}</span>}>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					title={folder || undefined}
					className={cn('min-w-0 font-normal text-muted-foreground', inline ? 'max-w-full @[320px]:max-w-[55%]' : 'max-w-56', inline && folder && '@max-[320px]:max-w-[calc(100%-2rem)]')}
					onClick={() =>
						void window.bots
							.directory(workspace?.folder)
							.then((picked) => {
								if (!picked) return;
								setFolder(picked);
								touch(['folder']);
							})
							.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
					}
				>
					<span className="truncate">{folder ? folder.split(/[\\/]/).filter(Boolean).pop() ?? folder : t('bots.folderWorkspace', 'Workspace')}</span>
				</Button>
				{folder && (
					<Button type="button" variant="ghost" size="icon-sm" aria-label={t('bots.folderClear', 'Use the workspace')} title={t('bots.folderClear', 'Use the workspace')} onClick={() => {
						setFolder('');
						touch(['folder']);
					}}>
						<X />
					</Button>
				)}
			</BotRow>
			<BotRow icon={Puzzle} title={t('bots.skills', 'Skills')}>
				<Picker
					label={t('bots.skills', 'Skills')}
					search={8}
					groups={[{ title: t('bots.skills', 'Skills'), items: installed.map((skill) => ({ id: skill.name, label: skill.name, description: skill.description })) }]}
					selected={skills ?? installed.map((skill) => skill.name)}
					onToggle={(names, on) => {
						setSkills((current = installed.map((skill) => skill.name)) => (on ? [...new Set([...current, ...names])] : current.filter((name) => !names.includes(name))));
						touch(['skills']);
					}}
				/>
			</BotRow>
			<BotRow icon={Wrench} title={t('bots.tools', 'Tools')}>
				<Picker
					label={t('bots.tools', 'Tools')}
					groups={BOT_TOOL_GROUPS.map((group) => ({
						title: t(`agentTools.groups.${group.titleKey}`, { defaultValue: group.titleKey.charAt(0).toUpperCase() + group.titleKey.slice(1) }),
						icon: group.icon,
						items: group.tools.filter(([, id]) => !BOT_ALWAYS_TOOLS.includes(id)).map(([label, id, description]) => ({
							id,
							label: t(`agentTools.names.${label}`, { defaultValue: label }),
							description: description && t(`agentTools.descriptions.${id}`, { defaultValue: description }),
						})),
					})).filter((group) => group.items.length > 0)}
					selected={BOT_TOOL_GROUPS.flatMap((group) => group.tools.map(([, id]) => id)).filter(on)}
					onToggle={(ids, enabled) => {
						toggle(ids, enabled);
						touch(['tools', 'toolsAsk']);
					}}
				/>
			</BotRow>
			{servers.length > 0 && (
				<BotRow icon={Network} title={<span title={t('bots.mcpHint', 'The MCP tools the bot may use. It has none unless you pick them here.')}>{t('bots.mcp', 'MCP tools')}</span>}>
					<Picker
						label={t('bots.mcp', 'MCP tools')}
						groups={servers}
						selected={mcp}
						onToggle={(ids, enabled) => {
							setMcp((current) => (enabled ? [...new Set([...current, ...ids])] : current.filter((id) => !ids.includes(id))));
							touch(['mcp']);
						}}
					/>
				</BotRow>
			)}
			<BotRow icon={Shield} title={<span title={t('bots.toolsAskHint', 'In a chat with you the bot asks before using these. When it works in the background nobody can answer, so it uses them without asking.')}>{t('bots.toolsAsk', 'Ask first')}</span>}>
				<Picker
					label={t('bots.toolsAsk', 'Ask first')}
					groups={BOT_TOOL_GROUPS.map((group) => ({
						title: t(`agentTools.groups.${group.titleKey}`, { defaultValue: group.titleKey.charAt(0).toUpperCase() + group.titleKey.slice(1) }),
						icon: group.icon,
						items: group.tools.filter(([, id]) => on(id)).map(([label, id, description]) => ({
							id,
							label: t(`agentTools.names.${label}`, { defaultValue: label }),
							description: description && t(`agentTools.descriptions.${id}`, { defaultValue: description }),
						})),
					})).filter((group) => group.items.length > 0)}
					selected={toolsAsk.filter(on)}
					onToggle={(ids, ask) => {
						setToolsAsk((current) => (ask ? [...new Set([...current, ...ids])] : current.filter((id) => !ids.includes(id))));
						touch(['toolsAsk']);
					}}
				/>
			</BotRow>
			<BotRow icon={Power} title={<span title={t('bots.enabledHint', 'Switched off, the bot starts none of its tasks, takes no messages and no work, and what it works on stops.')}>{t('bots.enabled', 'Enabled')}</span>}>
				<Switch
					aria-label={t('bots.enabled', 'Enabled')}
					checked={!disabled}
					onCheckedChange={(checked) => {
						setDisabled(!checked);
						touch(['disabled']);
					}}
				/>
			</BotRow>
		</div>
	);
	const selectedImage = avatar?.image?.replace(/^portraits-/, '');
	const avatarPicker = (
					<Popover onOpenChange={(open) => {
						if (open) setCollection(Object.keys(collections).find((name) => collections[name].includes(selectedImage ?? '')) ?? 'bots');
					}}>
						<PopoverAnchor asChild>
							<div className="flex items-center gap-3">
								<span className="relative size-16 shrink-0 overflow-hidden rounded-xl">
									{avatar && <BotAvatarView avatar={avatar} className="size-full" />}
									{drawing && (
										<span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">
											<Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
										</span>
									)}
								</span>
								<PopoverTrigger asChild>
									<Button type="button" variant="outline" size="sm">
										<Pencil />
										{t('bots.editAvatar', 'Edit avatar')}
									</Button>
								</PopoverTrigger>
							</div>
						</PopoverAnchor>
						<PopoverContent align="start" className="flex w-80 flex-col gap-3">
							<div className="relative mx-auto size-28 shrink-0 overflow-hidden rounded-2xl">
								{avatar && <BotAvatarView avatar={avatar} className="size-full rounded-none" />}
								{drawing && (
									<span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">
										<Loader2 className="size-5 animate-spin motion-reduce:animate-none" />
									</span>
								)}
							</div>
							<form
								className="flex flex-col gap-2"
								onSubmit={(event) => {
									event.preventDefault();
									draw();
								}}
							>
								<Label htmlFor="bot-look">{t('bots.look', 'Character (optional)')}</Label>
								<div className="relative">
									<Textarea
										id="bot-look"
										value={look}
										maxLength={300}
										className="min-h-20 resize-none pb-10 focus-visible:outline-none!"
										placeholder={t('bots.character', 'Such as Gandalf from The Lord of the Rings')}
										onChange={(event) => setLook(event.target.value)}
										onKeyDown={(event) => {
											if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
											event.preventDefault();
											if (!drawing) draw();
										}}
									/>
									<Button type="submit" size="sm" disabled={drawing} className="absolute right-2 bottom-2">
										{drawing ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Sparkles />}
										{t('bots.generate', 'Generate')}
									</Button>
								</div>
								<p className="text-xs text-muted-foreground">{t('bots.generateHint', "Drawn from the bot's name, detail and what it does.")}</p>
								<div className="flex min-w-0 items-center justify-between gap-2">
									<Label>{t('bots.imageModel', 'Image model')}</Label>
									<MediaModel kind="image" />
								</div>
							</form>
							{error && (
								<p role="alert" className="text-sm text-destructive">
									{error}
								</p>
							)}
							<Select value={collection} onValueChange={(value) => value && setCollection(value)}>
								<SelectTrigger size="sm" className="w-full" aria-label={t('bots.pictures', 'Pictures')}>
									<SelectValue className="capitalize">{collection === 'bots' ? t('bots.title', 'Bots') : collection.replaceAll('-', ' ')}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{Object.keys(collections).map((name) => (
										<SelectItem key={name} value={name} className="capitalize">
											{name === 'bots' ? t('bots.title', 'Bots') : name.replaceAll('-', ' ')}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<div key={collection} role="radiogroup" aria-label={t('bots.pictures', 'Pictures')} className="grid max-h-56 grid-cols-6 gap-1.5 overflow-y-auto p-1">
								{choices.map((style) => {
									const selected = !avatar?.file && selectedImage === style.image;
									return (
										<button
											key={style.image}
											type="button"
											role="radio"
											aria-checked={selected}
											aria-label={style.image}
											title={style.image}
											onClick={() => pick(style)}
											className={cn(
												'aspect-square overflow-hidden rounded-lg outline-none transition-shadow hover:ring-2 hover:ring-foreground/20 focus-visible:ring-2 focus-visible:ring-ring',
												selected && 'ring-2 ring-primary hover:ring-primary'
											)}
										>
											<BotAvatarView avatar={style} className="size-full rounded-none" />
										</button>
									);
								})}
							</div>
							<div className="grid grid-cols-2 gap-2">
								<Button type="button" variant="outline" size="sm" onClick={upload}>
									<ImageUp />
									{t('bots.upload', 'Upload')}
								</Button>
								<Select
									value={avatar?.file ?? ''}
									onOpenChange={(open) => {
										if (open)
											void window.library
												.list()
												.then((files) => setPictures(files.filter((file) => file.kind !== 'folder' && BOT_PICTURE.test(file.name))))
												.catch(() => setPictures([]));
									}}
									onValueChange={(file) => file && pick({ ...(avatar ?? randomAvatar()), file })}
								>
									<SelectTrigger size="sm" className="w-full" aria-label={t('bots.fromLibrary', 'Choose from the library')}>
										<Library />
										<SelectValue>{t('bots.library', 'Library')}</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{pictures.length === 0 && (
											<SelectItem value="" disabled>
												{t('bots.noPictures', 'No pictures in the library')}
											</SelectItem>
										)}
										{pictures.map((file) => (
											<SelectItem key={file.path} value={file.path}>
												<img src={libraryFileUrl(file.path)} alt="" className="size-6 rounded object-cover" />
												<span className="truncate">{file.relativePath}</span>
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						</PopoverContent>
					</Popover>
	);
	const form = (
		<div className={inline ? 'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 pb-4 [&>*]:shrink-0' : '-mx-4 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-1'}>
			{inline ? (
				<div className="flex flex-col gap-2 px-2">
					<div className="flex items-center gap-3">
						{avatar && <BotAvatarView avatar={avatar} className="size-10 rounded-xl" />}
						<div className="flex min-w-0 flex-1 flex-col gap-0.5">
							<h2 className="truncate text-sm font-medium">{unnamed ? bot?.name : name}</h2>
							{detail && <p className="truncate text-xs text-muted-foreground">{detail}</p>}
						</div>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							className="shrink-0 text-muted-foreground"
							aria-label={t('bots.editAbout', 'Edit name and description')}
							title={t('bots.editAbout', 'Edit name and description')}
							onClick={() => setPage('about')}
						>
							<Pencil />
						</Button>
					</div>
					{description && <Description text={description} />}
				</div>
			) : (
				<div className="flex flex-col gap-2 rounded-xl bg-muted/50 p-3">
					<div className="mb-2 flex items-start justify-between gap-3">{avatarPicker}</div>
					{about}
				</div>
			)}
			{top}
			{!inline && settings}
			{tasks.length ? (
				<BotSection
					id="tasks"
					bare={inline}
					count={inline ? tasks.length : undefined}
					onContextMenu={tasksMenu}
					title={t('bots.backgroundTasks', 'Background tasks')}
					action={inline && (
						<Button type="button" variant="ghost" size="icon-sm" aria-label={t('bots.addTask', 'Add a background task')} title={t('bots.addTask', 'Add a background task')} onClick={newTask}>
							<Plus />
						</Button>
					)}
				>
					<div className={inline ? 'space-y-0.5' : 'border-b border-border/60'}>
						{tasks.map((task) => (
							<BotTaskRow
								key={task.id}
								task={task}
								botId={bot?.id}
								folder={folder || workspace?.folder}
								bots={others}
								tasks={tasks}
								agents={offered(task.harness?.id)} models={groups}
								onPick={ask}
								paused={Boolean(task.id && task.trigger && taskPaused(runs, task.id))}
								onChange={changeTask}
								onRemove={() => removeTask(task.id)}
								onOpen={inline && task.id ? () => setPage({ task: task.id! }) : undefined}
								onMenu={() =>
									openTaskMenu({
										canRun: Boolean(bot) && run?.task !== task.id,
										paused: task.paused,
										disabled: task.disabled,
										t,
										onOpen: () => setPage({ task: task.id! }),
										onRun: () => runTask(task.id),
										onPause: bot && task.id && task.trigger ? () => pauseTask(task.id!, !task.paused) : undefined,
										onDisable: task.id ? () => changeTask({ ...task, disabled: !task.disabled }) : undefined,
										onRemove: () => discardTask(task.id),
									})
								}
							/>
						))}
					</div>
					{!inline && addRow}
				</BotSection>
			) : (
				!inline && <div className="shrink-0 overflow-hidden rounded-xl bg-muted/50">{addRow}</div>
			)}
			{!inline && (
				<Dialog open={draft !== undefined} onOpenChange={(open) => !open && setDraft(undefined)}>
					<DialogContent className="sm:max-w-lg">
						<DialogHeader>
							<DialogTitle>{t('bots.addTask', 'Add a background task')}</DialogTitle>
							<DialogDescription>{ownHint}</DialogDescription>
						</DialogHeader>
						{draft && (
							<div className="-ml-3">
								<BotTaskRow task={draft} folder={folder || workspace?.folder} bots={others} tasks={tasks} agents={offered(draft.harness?.id)} models={groups} onPick={ask} onChange={setDraft} />
							</div>
						)}
						<DialogFooter>
							<DialogClose render={<Button variant="outline">{t('common.cancel', 'Cancel')}</Button>} />
							{addButton}
						</DialogFooter>
					</DialogContent>
				</Dialog>
			)}
			{inline && (
				<BotSection id="bot-settings" bare title={t('settings.title', 'Settings')}>
					{settings}
					{bot && <BotMemory id={bot.id} />}
					<div className="flex flex-col gap-2 px-3 pt-4">
						{tasks.length === 0 && (
							<p className="text-xs text-muted-foreground">{t('bots.tasksEmpty', 'Let the bot work by itself, on a schedule, on a trigger or when you start it.')}</p>
						)}
						<Button type="button" className="h-auto min-h-8 w-full py-1 whitespace-normal" onClick={newTask}>
							<Plus aria-hidden="true" />
							{t('bots.addTask', 'Add a background task')}
						</Button>
					</div>
					{children}
				</BotSection>
			)}
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
		</div>
	);
	const submit = (
		<Button type="button" onClick={save} disabled={saving || !name.trim() || !avatar}>
			{bot ? t('common.save', 'Save') : t('bots.create', 'Create')}
		</Button>
	);

	if (inline)
		return (
			<div className="flex min-h-0 flex-1 flex-col">
				<div className="flex h-12 shrink-0 items-center justify-between gap-2 px-2.5" style={{ WebkitAppRegion: 'drag' } as CSSProperties}>
					<nav aria-label={t('bots.breadcrumb', 'Bot pages')} className="flex min-w-0 items-center text-xs text-muted-foreground" style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
						{page ? (
							<button
								type="button"
								onClick={() => {
									setPage(undefined);
									setDraft(undefined);
								}}
								className="min-w-0 truncate rounded-sm px-1.5 font-medium outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/55"
							>
								{bot?.name ?? name}
							</button>
						) : (
							<span aria-current="page" className="min-w-0 truncate px-1.5 font-medium text-foreground">
								{bot?.name ?? name}
							</span>
						)}
						{page && (
							<>
								<ChevronRight aria-hidden="true" className="mx-0.5 size-3 shrink-0 text-muted-foreground/60" />
								<span aria-current="page" className="min-w-0 truncate px-1.5 font-medium text-foreground">
									{page === 'task'
										? t('bots.addTask', 'Add a background task')
										: page === 'about'
											? t('bots.about', 'Name and description')
											: t('bots.task', 'Task')}
								</span>
							</>
						)}
					</nav>
					{toolbar}
				</div>
				{page === 'task' && draft ? (
					<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 pt-2 pb-4">
						<p className="px-3 text-sm text-muted-foreground">{ownHint}</p>
						<div className="shrink-0">
							<BotTaskRow task={draft} folder={folder || workspace?.folder} bots={others} tasks={tasks} agents={offered(draft.harness?.id)} models={groups} onPick={ask} onChange={setDraft} />
						</div>
						<div className="flex justify-end gap-2">
							<Button
								type="button"
								variant="outline"
								onClick={() => {
									setPage(undefined);
									setDraft(undefined);
								}}
							>
								{t('common.cancel', 'Cancel')}
							</Button>
							{addButton}
						</div>
					</div>
				) : opened ? (
					<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 pt-2 pb-4">
						<p className="px-3 text-sm text-muted-foreground">{ownHint}</p>
						<div className="shrink-0">
							<BotTaskRow key={opened.id} task={opened} botId={bot?.id} folder={folder || workspace?.folder} bots={others} tasks={tasks} agents={offered(opened.harness?.id)} models={groups} onPick={ask} onChange={changeTask} />
						</div>
						<div className="overflow-hidden rounded-xl bg-muted/50">
							<BotRow
								title={t('bots.runNow', 'Run now')}
								onClick={() => runTask(opened.id)}
							>
								{run?.task === opened.id ? (
									<Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-label={t('bots.running', 'Running')} />
								) : (
									<Play className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
								)}
							</BotRow>
							<BotRow
								title={t('bots.removeTask', 'Remove task')}
								onClick={() => discardTask(opened.id)}
							>
								<X className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
							</BotRow>
						</div>
						{error && (
							<p role="alert" className="px-3 text-sm text-destructive">
								{error}
							</p>
						)}
					</div>
				) : page === 'about' ? (
					<div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2.5 pt-2 pb-4 [&>*]:shrink-0">
						{avatarPicker}
						{about}
						{error && (
							<p role="alert" className="text-sm text-destructive">
								{error}
							</p>
						)}
						<div className="flex justify-end">
							<Button type="button" onClick={() => setPage(undefined)}>
								{t('common.done', 'Done')}
							</Button>
						</div>
					</div>
				) : (
					!onBack && form
				)}
				{dialog}
			</div>
		);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{bot ? t('bots.edit', 'Edit bot') : from ? t('bots.copy', 'Copy bot') : t('bots.new', 'New bot')}</DialogTitle>
					<DialogDescription>{t('bots.description', 'A bot is an agent with its own prompt, model, tools and chats.')}</DialogDescription>
				</DialogHeader>
				{form}
				<DialogFooter>
					<DialogClose render={<Button variant="outline">{t('common.cancel', 'Cancel')}</Button>} />
					{submit}
				</DialogFooter>
				{dialog}
			</DialogContent>
		</Dialog>
	);
}
