import { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { Bot as BotIcon, ChevronRight, Cpu, Folder, ImageUp, Library, ListTodo, Loader2, Mic, Network, Pencil, Play, Plus, Puzzle, Shield, Sparkles, Workflow, Wrench, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
	BOT_DESCRIPTION_MAX,
	BOT_DETAIL_MAX,
	BOT_NAME_MAX,
	BOT_PICTURE,
	type Bot,
	type BotAvatar,
	type BotInput,
	type BotTaskInput,
} from '@shared/bot';
import { taskPaused } from '@shared/bot_paused';
import { withNeeds } from '@shared/bot_needs';
import { botSkills } from '@shared/bot_skills';
import { BOT_DEFAULT_TOOLS, BOT_TOOL_IDS, botTools } from '@shared/bot_tools';
import { botIds } from '@shared/bot_ids';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { avatarPrompt } from '@/components/app/bots/prompt';
import { avatarStyles } from '@/components/app/bots/styles';
import { ModelProviderSelect } from '@/components/model-provider-select';
import { PromptFolders } from '@/components/prompt-folders';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { loadable } from '@/lib/loadable';
import { cn } from '@/lib/utils';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { modelGroups, type ModelGroup } from '../groups';
import { effortLevels } from '../effort/levels';
import type { ModelReasoningEffort } from '@shared/agent_types';
import { CODING_THINKING_LEVELS, type CodingHarnessInfo, type CodingModel, type CodingThinkingLevel } from '@shared/coding_types';
import type { LibraryFile } from '@shared/library_types';
import type { SkillInfo } from '@shared/skills_types';
import { terminalPrograms } from '@shared/terminal';
import { libraryFileUrl } from '@/pages/library/url';
import { MediaModel } from '../../workspace/MediaModel';
import { useClaude } from './claude';
import { Picker, type PickerGroup } from './Picker';
import { BOT_TOOL_GROUPS } from './tools';
import { BotMemory } from './Memory';
import { BotRow } from './Row';
import { BotSection } from './Section';
import { BotTaskRow } from './Task';
import { openTasksMenu } from './tasksMenu';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';

// A saved list as the one-function tools the editor shows: a main tool id gives way to its functions.
const functions = (ids?: readonly string[]): string[] => botIds(ids).filter((id) => botIds([id]).length === 1);

const randomAvatar = (): BotAvatar => {
	const styles = avatarStyles();
	return styles[Math.floor(Math.random() * styles.length)];
};

// Creates a bot, or edits one when bot is given, or creates a copy of from; inline, the form sits in the page instead of a dialog
// and every change to the bot is saved as it is made.
export function BotEdit({
	open,
	bot,
	from,
	inline,
	onOpenChange,
	onSaved,
	toolbar,
	top,
	children,
}: {
	readonly open: boolean;
	readonly bot?: Bot;
	readonly from?: Bot;
	readonly inline?: boolean;
	readonly onOpenChange?: (open: boolean) => void;
	readonly onSaved: (bot: Bot, created: boolean) => void;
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
	const [choices] = useState(avatarStyles);
	const [look, setLook] = useState('');
	// The pictures in the library, read when the select opens.
	const [pictures, setPictures] = useState<LibraryFile[]>([]);
	const [name, setName] = useState('');
	const [detail, setDetail] = useState('');
	const [description, setDescription] = useState('');
	const [model, setModel] = useState({ providerId: '', modelId: '' });
	const [fallback, setFallback] = useState({ providerId: '', modelId: '' });
	const [effort, setEffort] = useState<ModelReasoningEffort>();
	// The speech-to-text model for dictation in the bot's chats; an empty model is the one in Settings.
	const [transcription, setTranscription] = useState({ providerId: '', modelId: '' });
	// The folder the bot works in; empty is the workspace files.
	const [folder, setFolder] = useState('');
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
	const [page, setPage] = useState<'task' | 'about' | { readonly task: string }>();
	// The background task started with Run now and when, until a run of it after that is recorded.
	const [run, setRun] = useState<{ readonly task: string; readonly since: number }>();
	const [installed, setInstalled] = useState<SkillInfo[]>([]);
	const [saving, setSaving] = useState(false);
	const [drawing, setDrawing] = useState(false);
	const [error, setError] = useState('');
	const [groups, setGroups] = useState<ModelGroup[]>([]);
	// The coding agent that answers in place of Kucedr's own agent, with its model; an empty model is the agent's own in Settings > Coding.
	const [harness, setHarness] = useState<NonNullable<Bot['harness']> & { readonly modelId: string }>();
	const claude = useClaude(Boolean(harness?.terminal));
	const ultraId = useId();
	// The coding agents with the models they can run; one that is not signed in has none.
	const [agents, setAgents] = useState<
		{ id: string; name: string; icon?: string; iconDark?: string; features?: CodingHarnessInfo['features']; fallback: string; models: ({ id: string; name: string; thinkingLevels?: readonly CodingThinkingLevel[] } & Pick<CodingModel, 'fast' | 'ultra'>)[] }[]
	>([]);
	// The coding agents' programs installed here, which a terminal bot runs with their own sign-ins.
	const [programs, setPrograms] = useState<readonly string[]>([]);
	// Inline, a change waits a moment and then saves the bot; the bot it saved does not reload the form.
	const live = Boolean(inline && bot);
	const [changed, setChanged] = useState(0);
	const own = useRef<Bot>(undefined);
	const pending = useRef<() => void>(undefined);
	const touch = (): void => {
		if (live) setChanged((count) => count + 1);
	};

	useEffect(() => {
		if (!open || (bot && bot === own.current)) return;
		const source = bot ?? from;
		setAvatar(source?.avatar ?? randomAvatar());
		setName(bot?.name ?? (from ? t('bots.copyName', { name: from.name, defaultValue: '{{name}} copy' }).slice(0, BOT_NAME_MAX) : ''));
		setDetail(source?.detail ?? '');
		setDescription(source?.description ?? '');
		setTranscription(source?.transcription ?? { providerId: '', modelId: '' });
		setFolder(source?.folder ?? '');
		setTools(source ? botTools(source) : [...BOT_DEFAULT_TOOLS]);
		setToolsAsk(functions(source?.toolsAsk));
		setMcp([...(source?.mcp ?? [])]);
		void window.mcp
			.registry()
			.then((registry) =>
				Promise.all(
					registry.servers
						.filter((server) => server.data.enabled !== false)
						.map(async (server) => {
							const listed = await window.mcp.catalog(server.id).catch(() => undefined);
							const tools = listed?.toolDetails ?? listed?.tools.map((name) => ({ name, description: undefined })) ?? [];
							return {
								title: server.data.name || server.id,
								icon: Network,
								items: tools.map((tool) => ({ id: `mcp__${server.id}__${tool.name}`, label: tool.name, description: tool.description })),
							};
						})
				)
			)
			.then((listed) => setServers(listed.filter((server) => server.items.length > 0)))
			.catch(() => setServers([]));
		setTasks((source?.tasks ?? []).map((task) => (bot ? task : { ...task, id: crypto.randomUUID() })));
		void window.bots
			.list()
			.then((list) => setOthers(list.filter((item) => item.id !== bot?.id)))
			.catch(() => setOthers([]));
		setSkills(source ? botSkills(source) : []);
		void window.skills
			.list()
			.then((items) => setInstalled(loadable(items).filter((skill, index, all) => all.findIndex((other) => other.name === skill.name) === index)))
			.catch(() => setInstalled([]));
		setError('');
		void (window.provider?.list('models').catch(() => []) ?? Promise.resolve([]))
			.then((configured) => modelGroups(configured.find((provider) => provider.id === CUSTOM_PROVIDER_ID)))
			.then(setGroups)
			.catch(() => setGroups(providerIdsFor('llm').map((id) => ({ id, models: providerModels(id, 'llm') }))));
		void window.terminalAPI
			.programs()
			.then(setPrograms)
			.catch(() => setPrograms([]));
		void window.coding
			.listHarnesses()
			.then((list) =>
				Promise.all(
					list.map(async ({ id, name, icon, iconDark, features }) => {
						const providers = (await window.coding.listModels(id).catch(() => undefined))?.providers ?? [];
						const fallback = (await window.coding.getSettings(id).catch(() => undefined))?.modelId ?? '';
						const models = providers.some((provider) => provider.configured) ? providers.flatMap((provider) => provider.models) : [];
						return {
							id,
							name,
							icon,
							iconDark,
							features,
							fallback,
							models: [...new Map(models.map((item) => [item.id, { id: item.id, name: item.name, thinkingLevels: item.thinkingLevels, fast: item.fast, ultra: item.ultra }])).values()],
						};
					})
				)
			)
			.then(setAgents)
			.catch(() => setAgents([]));
		const thinking = source?.harness?.effort;
		setEffort(source?.harness ? (thinking === 'off' ? undefined : thinking) : source?.effort);
		setHarness(source?.harness ? { ...source.harness, modelId: source.harness.modelId ?? '' } : undefined);
		if (source) setModel(source.model ?? { providerId: '', modelId: '' });
		if (!source?.model)
			void Promise.all([window.agent.getProvider(), window.agent.getModelId()])
				.then(([provider, modelId]) => (source ? setFallback : setModel)({ providerId: provider?.id ?? '', modelId: modelId ?? '' }))
				.catch(() => undefined);
	}, [open, bot, from, t]);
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
	// Another bot opens on its settings.
	useEffect(() => {
		setPage(undefined);
		setDraft(undefined);
	}, [bot?.id]);

	const upload = (): void => {
		setError('');
		void window.library
			.select()
			.then((files) => {
				const file = files?.find((entry) => BOT_PICTURE.test(entry.name))?.path;
				if (file) pick({ ...(avatar ?? randomAvatar()), file });
			})
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};
	// The coding agents a bot can run on: signed in, or the one it runs on already; a terminal bot's, installed here.
	const signed = agents.filter((group) => group.models.length > 0 || group.id === harness?.id);
	const terminals = agents
		.filter((group) => programs.includes(group.id) || group.id === harness?.id)
		.map((group) => (group.id === 'claude' && claude.models.length ? { ...group, models: claude.models } : group));
	const ready = harness?.terminal ? terminals : signed;
	const agent = ready.find((group) => group.id === harness?.id);
	// A coding agent's efforts are its model's own; none picked leaves the agent's effort in Settings > Coding.
	const thinking = (agent?.models.find((item) => item.id === harness?.modelId)?.thinkingLevels ?? CODING_THINKING_LEVELS).filter((level) => level !== 'off');
	const shown = model.providerId ? model : fallback;
	const efforts = harness ? { levels: thinking, fallback: undefined } : effortLevels(groups, shown.providerId, shown.modelId);
	// Every speech-to-text model, each provider with the choice to go back to the one in Settings.
	const speech = providerIdsFor('speech-to-text').map((id) => ({ id, models: [{ id: '', name: t('bots.harnessModel', 'Default') }, ...providerModels(id, 'speech-to-text')] }));
	const on = (id: string): boolean => tools.includes(id);
	// Picking a tool picks the functions it needs too; one switched off by hand stays off.
	const toggle = (ids: readonly string[], enabled: boolean): void =>
		setTools((current) => (enabled ? [...new Set([...current, ...withNeeds(ids)])] : current.filter((id) => !ids.includes(id))));
	// Uses the image model picked in the editor; without one the app's default image model draws it.
	const draw = (): void => {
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
				const file = result.path;
				pick({ ...(avatar ?? randomAvatar()), file });
			})
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
			.finally(() => setDrawing(false));
	};
	const save = (): void => {
		if (!avatar || !name.trim()) return;
		const input: BotInput = {
			name: name.trim(),
			detail: detail.trim(),
			description,
			avatar,
			...(harness
				? { harness: { ...harness, effort: thinking.find((level) => level === effort) ?? (harness.effort === 'off' ? 'off' : undefined) } }
				: {
						...(model.providerId && model.modelId ? { model } : {}),
						...(effort && (efforts.levels.includes(effort) || !groups.find((group) => group.id === shown.providerId)?.models.some((item) => item.id === shown.modelId)) ? { effort } : {}),
					}),
			...(transcription.providerId && transcription.modelId ? { transcription } : {}),
			...(folder ? { folder } : {}),
			...(skills ? { skills } : {}),
			...((bot ?? from)?.online ? { online: true } : {}),
			tools,
			toolsAsk: toolsAsk.filter((id) => on(id) || !BOT_TOOL_IDS.includes(id)),
			mcp,
			// A task keeps what it picked only while the bot runs on that kind: a model, a coding agent or a terminal program.
			tasks: tasks.map(({ harness: agent, model: picked, effort: level, ...task }) => ({
				...task,
				...(harness && agent && (!harness.terminal || terminalPrograms.some((program) => program === agent.id)) ? { harness: agent } : {}),
				...(!harness && picked ? { model: picked, ...(level ? { effort: level } : {}) } : {}),
			})),
		};
		setSaving(true);
		setError('');
		void (bot ? window.bots.update(bot.id, input) : window.bots.create(input))
			.then((saved) => {
				if (live) {
					own.current = saved;
					setTasks((current) =>
						current.map((task) => {
							const kept = saved.tasks?.find((item) => item.id === task.id);
							return kept ? { ...task, hook: kept.hook } : task;
						})
					);
				}
				onSaved(saved, !bot);
			})
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
			.finally(() => setSaving(false));
	};

	// The save of the render that made the change, so a change made just before another bot opens goes to its own bot.
	useEffect(() => {
		if (!changed) return;
		pending.current = save;
		const timer = setTimeout(() => {
			pending.current = undefined;
			save();
		}, 400);
		return () => clearTimeout(timer);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [changed]);
	useEffect(() => () => pending.current?.(), []);
	const pick = (next: BotAvatar): void => {
		setAvatar(next);
		touch();
	};
	const addTask = (task: BotTaskInput): void => {
		setTasks([...tasks, task]);
		setDraft(undefined);
		setPage(undefined);
		touch();
	};
	const changeTask = (next: BotTaskInput): void => {
		setTasks((current) => current.map((item) => (item.id === next.id ? next : item)));
		touch();
	};
	const removeTask = (id?: string): void => {
		setTasks((current) => current.filter((item) => item.id !== id));
		touch();
	};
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
					touch();
				}),
		});
	};
	const addRow = (
		<BotRow icon={tasks.length ? undefined : ListTodo} title={t('bots.addTask', 'Add a background task')} onClick={newTask}>
			{tasks.length ? <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
		</BotRow>
	);
	const about = (
		<>
				<Input
					id="bot-name"
					autoFocus
					value={name}
					maxLength={BOT_NAME_MAX}
					aria-label={t('bots.name', 'Name')}
					onChange={(event) => {
						setName(event.target.value);
						touch();
					}}
					placeholder={t('bots.namePlaceholder', 'Researcher')}
					className="h-9 min-w-0 rounded-lg bg-transparent px-2.5 text-base font-medium focus-visible:outline-none! disabled:border-0 disabled:px-0 md:text-base dark:bg-input/30 dark:disabled:bg-transparent"
				/>
				<Input
					id="bot-detail"
					value={detail}
					maxLength={BOT_DETAIL_MAX}
					aria-label={t('bots.detail', 'Detail')}
					onChange={(event) => {
						setDetail(event.target.value);
						touch();
					}}
					placeholder={t('bots.detailPlaceholder', 'Its specialization, such as Developer or Social media')}
					className="h-8 min-w-0 rounded-lg bg-transparent px-2.5 text-sm text-muted-foreground focus-visible:outline-none! dark:bg-input/30"
				/>
				<PromptFolders
					value={description}
					onValueChange={(next) => {
						setDescription(next);
						touch();
					}}
				>
					<Textarea
						aria-label={t('bots.prompt', 'What it does')}
						value={description}
						maxLength={BOT_DESCRIPTION_MAX}
						onChange={(event) => {
							setDescription(event.target.value);
							touch();
						}}
						placeholder={t('bots.aboutPlaceholder', 'Reads the news every morning and writes a short brief.')}
						className="max-h-64 min-h-16 focus-visible:outline-none! focus-visible:border-input focus-visible:ring-0"
					/>
				</PromptFolders>
		</>
	);
	const form = (
		<div className={inline ? 'flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 pb-4 [&>*]:shrink-0' : '-mx-4 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-1'}>
			<div className="flex flex-col gap-2 rounded-xl bg-muted/50 p-3">
				<div className={inline ? 'flex items-center gap-3' : 'mb-2 flex items-start justify-between gap-3'}>
					<Popover>
						<PopoverTrigger asChild>
							<button
								type="button"
								aria-label={t('bots.editAvatar', 'Edit avatar')}
								title={t('bots.editAvatar', 'Edit avatar')}
								className="group/avatar relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl outline-none transition-shadow hover:ring-2 hover:ring-foreground/20 focus-visible:ring-2 focus-visible:ring-ring"
							>
								{avatar && <BotAvatarView avatar={avatar} className="size-full" />}
								<span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 transition-opacity group-hover/avatar:opacity-100 group-focus-visible/avatar:opacity-100">
									{drawing ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <Pencil className="size-4" />}
								</span>
							</button>
						</PopoverTrigger>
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
							<div role="radiogroup" aria-label={t('bots.pictures', 'Pictures')} className="grid grid-cols-6 gap-1.5 border-t pt-3">
								{choices.map((style) => {
									const selected = !avatar?.file && avatar?.image === style.image;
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
					{inline && (
						<button
							type="button"
							title={t('bots.editAbout', 'Edit name and description')}
							onClick={() => setPage('about')}
							className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
						>
							<span className="flex min-w-0 flex-1 flex-col gap-1">
								<span className="truncate text-lg font-medium">{name}</span>
								{detail && <span className="truncate text-base text-muted-foreground">{detail}</span>}
							</span>
							<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
						</button>
					)}
				</div>
				{inline ? (
					description && (
						<button
							type="button"
							title={t('bots.editAbout', 'Edit name and description')}
							onClick={() => setPage('about')}
							className="-m-1 rounded-lg p-1 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
						>
							<span className="line-clamp-4 whitespace-pre-line text-sm text-muted-foreground">{description}</span>
						</button>
					)
				) : (
					about
				)}
			</div>
			{top}
			<div className="shrink-0 overflow-hidden rounded-xl bg-muted/50">
				<BotRow icon={BotIcon} title={t('bots.type', 'Type')}>
					<Select
						value={harness ? (harness.terminal ? 'terminal' : 'harness') : 'agent'}
						onValueChange={(value) => {
							if (!value || value === (harness ? (harness.terminal ? 'terminal' : 'harness') : 'agent')) return;
							touch();
							if (value === 'agent') return setHarness(undefined);
							const terminal = value === 'terminal' || undefined;
							const kept = terminal || signed.find((group) => group.id === harness?.id)?.models.some((item) => item.id === harness?.modelId);
							setHarness(
								harness
									? { ...harness, terminal, modelId: kept ? harness.modelId : '', ultra: terminal && harness.ultra }
									: { id: (terminal ? terminals : signed)[0].id, modelId: '', toolMode: 'coding', terminal }
							);
						}}
					>
						<SelectTrigger className="w-auto" aria-label={t('bots.type', 'Type')}>
							<SelectValue>{harness?.terminal ? t('bots.typeTerminal', 'Terminal') : harness ? t('bots.typeHarness', 'Harness') : t('bots.typeAgent', 'Agent')}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="agent">{t('bots.typeAgent', 'Agent')}</SelectItem>
							<SelectItem value="harness" disabled={!harness && signed.length === 0}>
								{t('bots.typeHarness', 'Harness')}
							</SelectItem>
							<SelectItem value="terminal" disabled={!harness && terminals.length === 0}>
								{t('bots.typeTerminal', 'Terminal')}
							</SelectItem>
						</SelectContent>
					</Select>
				</BotRow>
				<BotRow icon={Cpu} title={t('bots.model', 'Model')}>
					<ModelProviderSelect
						idPrefix="bot"
						providerGroups={
							harness
								? // A coding agent answers in place of a model; its empty model is the one set in Settings > Coding.
									ready.map((group) => ({ ...group, models: [{ id: '', name: t('bots.harnessModel', 'Default') }, ...group.models] }))
								: groups
						}
						providerId={harness ? harness.id : shown.providerId}
						modelId={harness ? harness.modelId : shown.modelId}
						onChange={(providerId, modelId) => {
							touch();
							if (!harness) return setModel({ providerId, modelId });
							const next = ready.find((group) => group.id === providerId);
							const picked = next?.models.find((item) => item.id === (modelId || next.fallback));
							setHarness({
								...harness,
								id: providerId,
								modelId,
								effort: undefined,
								plan: harness.plan && next?.features?.includes('plan'),
								fast: harness.fast && picked?.fast,
								ultra: harness.ultra && (harness.terminal ? claude.ultra(providerId, modelId) : picked?.ultra),
							});
						}}
						disabled={harness ? ready.length === 0 : groups.length === 0}
						inline
						compactPopover
						effortLevels={efforts.levels}
						effort={effort && efforts.levels.includes(effort) ? effort : undefined}
						defaultEffort={efforts.fallback}
						onEffortChange={(next) => {
							if (!harness && next) setModel(shown);
							setEffort(next);
							touch();
						}}
						showFieldLabel={false}
						buttonClassName="h-8 max-w-56 gap-1.5 px-2 text-sm font-normal text-muted-foreground shadow-none hover:text-foreground [&>svg:last-child]:hidden"
						labels={{ label: t('bots.model', 'Model'), placeholder: harness?.modelId || undefined }}
					/>
				</BotRow>
				{harness?.terminal && claude.ultra(harness.id, harness.modelId) && (
				<BotRow icon={Workflow} title={<Label htmlFor={ultraId} title={t('bots.ultraTip', 'Split big work over many agents of its own')} className="text-sm font-normal">{t('bots.ultracode', 'Ultracode')}</Label>}>
					<Switch
						id={ultraId}
						checked={Boolean(harness.ultra)}
						onCheckedChange={(ultra) => {
							setHarness({ ...harness, ultra });
							touch();
						}}
						className="shrink-0"
					/>
				</BotRow>
				)}
				{!harness?.terminal && (
				<BotRow icon={Mic} title={<span title={t('bots.transcriptionHint', "Writes down what you dictate in the bot's chats.")}>{t('bots.transcription', 'Transcription model')}</span>}>
					<ModelProviderSelect
						idPrefix="bot-transcription"
						providerGroups={speech}
						providerId={transcription.providerId}
						modelId={transcription.modelId}
						onChange={(providerId, modelId) => {
							setTranscription({ providerId, modelId });
							touch();
						}}
						disabled={speech.length === 0}
						inline
						compactPopover
						showFieldLabel={false}
						buttonClassName="h-8 max-w-56 gap-1.5 px-2 text-sm font-normal text-muted-foreground shadow-none hover:text-foreground [&>svg:last-child]:hidden"
						labels={{ label: t('bots.transcription', 'Transcription model'), placeholder: t('bots.harnessModel', 'Default') }}
					/>
				</BotRow>
				)}
				<BotRow icon={Folder} title={<span title={t('bots.folderHint', 'The folder the bot works in. Without one it works in the workspace files.')}>{t('bots.folder', 'Folder')}</span>}>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						title={folder || undefined}
						className="max-w-56 font-normal text-muted-foreground"
						onClick={() =>
							void window.bots
								.directory()
								.then((picked) => {
									if (!picked) return;
									setFolder(picked);
									touch();
								})
								.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
						}
					>
						<span className="truncate">{folder ? folder.split(/[\\/]/).filter(Boolean).pop() ?? folder : t('bots.folderWorkspace', 'Workspace')}</span>
					</Button>
					{folder && (
						<Button type="button" variant="ghost" size="icon-sm" aria-label={t('bots.folderClear', 'Use the workspace')} title={t('bots.folderClear', 'Use the workspace')} onClick={() => {
							setFolder('');
							touch();
						}}>
							<X />
						</Button>
					)}
				</BotRow>
				{harness && (
				<BotRow icon={Shield} title={t('bots.harnessPermissions', 'Permissions')}>
					<Select
						value={harness.toolMode ?? 'coding'}
						onValueChange={(value) => {
							if (!value) return;
							setHarness({ ...harness, toolMode: value as 'coding' | 'auto' });
							touch();
						}}
					>
						<SelectTrigger className="w-auto" aria-label={t('bots.harnessPermissions', 'Permissions')}>
							<SelectValue>{harness.toolMode === 'auto' ? t('bots.harnessAllow', 'Allow edits and commands') : t('bots.harnessAsk', 'Ask first')}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="coding">{t('bots.harnessAsk', 'Ask first')}</SelectItem>
							<SelectItem value="auto">{t('bots.harnessAllow', 'Allow edits and commands')}</SelectItem>
						</SelectContent>
					</Select>
				</BotRow>
				)}
				{!harness && (
				<>
				<BotRow icon={Puzzle} title={t('bots.skills', 'Skills')}>
					<Picker
						label={t('bots.skills', 'Skills')}
						search={8}
						groups={[{ title: t('bots.skills', 'Skills'), items: installed.map((skill) => ({ id: skill.name, label: skill.name, description: skill.description })) }]}
						selected={skills ?? installed.map((skill) => skill.name)}
						onToggle={(names, on) => {
							setSkills((current = installed.map((skill) => skill.name)) => (on ? [...new Set([...current, ...names])] : current.filter((name) => !names.includes(name))));
							touch();
						}}
					/>
				</BotRow>
				<BotRow icon={Wrench} title={t('bots.tools', 'Tools')}>
					<Picker
						label={t('bots.tools', 'Tools')}
						groups={BOT_TOOL_GROUPS.map((group) => ({
							title: t(`agentTools.groups.${group.titleKey}`, { defaultValue: group.titleKey.charAt(0).toUpperCase() + group.titleKey.slice(1) }),
							icon: group.icon,
							items: group.tools.map(([label, id, description]) => ({
								id,
								label: t(`agentTools.names.${label}`, { defaultValue: label }),
								description: description && t(`agentTools.descriptions.${id}`, { defaultValue: description }),
							})),
						}))}
						selected={BOT_TOOL_GROUPS.flatMap((group) => group.tools.map(([, id]) => id)).filter(on)}
						onToggle={(ids, enabled) => {
							toggle(ids, enabled);
							touch();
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
								touch();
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
							touch();
						}}
					/>
				</BotRow>
				</>
				)}
			</div>
			{tasks.length ? (
				<BotSection id="tasks" onContextMenu={tasksMenu} title={t('bots.backgroundTasks', 'Background tasks')}>
					<div className="border-b border-border/60">
						{tasks.map((task) => (
							<BotTaskRow
								key={task.id}
								task={task}
								botId={bot?.id}
								bots={others}
								agents={harness && (harness.terminal ? terminals : signed)} models={harness ? undefined : groups}
								paused={Boolean(task.id && task.trigger && taskPaused(bot?.runs, task.id))}
								onChange={changeTask}
								onRemove={() => removeTask(task.id)}
								onOpen={inline && task.id ? () => setPage({ task: task.id! }) : undefined}
							/>
						))}
					</div>
					{addRow}
				</BotSection>
			) : (
				<div className="overflow-hidden rounded-xl bg-muted/50">{addRow}</div>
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
								<BotTaskRow task={draft} bots={others} agents={harness && (harness.terminal ? terminals : signed)} models={harness ? undefined : groups} onChange={setDraft} />
							</div>
						)}
						<DialogFooter>
							<DialogClose render={<Button variant="outline">{t('common.cancel', 'Cancel')}</Button>} />
							{addButton}
						</DialogFooter>
					</DialogContent>
				</Dialog>
			)}
			{inline && bot && <BotMemory id={bot.id} />}
			{children}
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
								<ChevronRight aria-hidden="true" className="mx-0.5 size-3 shrink-0 text-muted-foreground/60" strokeWidth={1.8} />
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
						<div className="overflow-hidden rounded-xl bg-muted/50">
							<BotTaskRow task={draft} bots={others} agents={harness && (harness.terminal ? terminals : signed)} models={harness ? undefined : groups} onChange={setDraft} />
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
						<div className="overflow-hidden rounded-xl bg-muted/50">
							<BotTaskRow key={opened.id} task={opened} botId={bot?.id} bots={others} agents={harness && (harness.terminal ? terminals : signed)} models={harness ? undefined : groups} onChange={changeTask} />
						</div>
						<div className="overflow-hidden rounded-xl bg-muted/50">
							<BotRow
								title={t('bots.runNow', 'Run now')}
								onClick={() => {
									const id = opened.id;
									if (!bot || !id || run?.task === id) return;
									void confirm({
										title: t('bots.runNow', 'Run now'),
										description: t('bots.confirmRunTask', 'Run this background task now?'),
										confirmLabel: t('bots.run', 'Run'),
										confirmVariant: 'default',
									}).then((confirmed) => {
										if (!confirmed) return;
										setError('');
										setRun({ task: id, since: Date.now() });
										void window.bots.run(bot.id, id).catch((reason: unknown) => {
											setRun(undefined);
											setError(reason instanceof Error ? reason.message : String(reason));
										});
									});
								}}
							>
								{run?.task === opened.id ? (
									<Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-label={t('bots.running', 'Running')} />
								) : (
									<Play className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
								)}
							</BotRow>
							<BotRow
								title={t('bots.removeTask', 'Remove task')}
								onClick={() =>
									void confirm({
										title: t('bots.removeTask', 'Remove task'),
										description: t('bots.confirmRemoveTask', 'Remove this background task? It will no longer run.'),
										confirmLabel: t('common.remove', 'Remove'),
									}).then((confirmed) => {
										if (!confirmed) return;
										removeTask(opened.id);
										setPage(undefined);
									})
								}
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
					<div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pt-2 pb-4">
						{about}
						{error && (
							<p role="alert" className="px-3 text-sm text-destructive">
								{error}
							</p>
						)}
					</div>
				) : (
					form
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
