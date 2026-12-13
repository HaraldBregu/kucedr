import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Activity, ArrowUp, CalendarClock, ChevronLeft, ChevronRight, Copy, Cpu, FileText, ImageUp, ListTodo, Loader2, Network, Pencil, Puzzle, Shield, Sparkles, Wrench, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotAvatar, BotInput, BotTrigger } from '@shared/bot';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { avatarStyles } from '@/components/app/bots/styles';
import { ModelProviderSelect } from '@/components/model-provider-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { modelGroups, type ModelGroup } from '../groups';
import { effortLevels } from '../effort/levels';
import type { ModelReasoningEffort } from '@shared/agent_types';
import type { SkillInfo } from '@shared/skills_types';
import { MediaModel } from '../../workspace/MediaModel';
import { Picker, type PickerGroup } from './Picker';
import { enhance } from './enhance';
import { BOT_TOOL_GROUPS } from './tools';
import { describeSchedule } from '../../settings/pages/tasks/schedule';
import { BotRow } from './Row';
import { BotSection } from './Section';

// A new bot starts with only the core tools on.
const DEFAULT_OFF = BOT_TOOL_GROUPS.filter((group) => group.titleKey !== 'core').flatMap((group) => group.tools.map(([, id]) => id));

type Every = 'none' | 'hour' | 'day' | 'weekdays' | 'week' | 'custom';
type Watch = 'none' | BotTrigger['kind'];

// Reads a saved cron back into the simple choices; anything else is a custom cron.
const readSchedule = (cron: string | undefined): { every: Every; time: string; weekday: string } => {
	const base = { every: 'none' as Every, time: '09:00', weekday: '1' };
	if (!cron) return base;
	if (cron === '0 * * * *') return { ...base, every: 'hour' };
	const match = /^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6])$/.exec(cron);
	if (!match) return { ...base, every: 'custom' };
	const time = `${match[2].padStart(2, '0')}:${match[1].padStart(2, '0')}`;
	if (match[3] === '*') return { ...base, every: 'day', time };
	if (match[3] === '1-5') return { ...base, every: 'weekdays', time };
	return { every: 'week', time, weekday: match[3] };
};

const randomAvatar = (): BotAvatar => {
	const styles = avatarStyles();
	return styles[Math.floor(Math.random() * styles.length)];
};

// Creates a bot, or edits one when bot is given, or creates a copy of from; inline, the form sits in the page instead of a dialog,
// and with onEditingChange it stays read-only until Edit is clicked.
export function BotEdit({
	open,
	bot,
	from,
	inline,
	editing,
	onEditingChange,
	onOpenChange,
	onSaved,
	children,
}: {
	readonly open: boolean;
	readonly bot?: Bot;
	readonly from?: Bot;
	readonly inline?: boolean;
	readonly editing?: boolean;
	readonly onEditingChange?: (editing: boolean) => void;
	readonly onOpenChange?: (open: boolean) => void;
	readonly onSaved: (bot: Bot, created: boolean) => void;
	// Shown at the end of the form.
	readonly children?: ReactNode;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const [avatar, setAvatar] = useState<BotAvatar>();
	const [choices] = useState(avatarStyles);
	const [describing, setDescribing] = useState(false);
	const [look, setLook] = useState('');
	const [name, setName] = useState('');
	const [prompt, setPrompt] = useState('');
	const [model, setModel] = useState({ providerId: '', modelId: '' });
	const [effort, setEffort] = useState<ModelReasoningEffort>();
	const [toolsOff, setToolsOff] = useState<string[]>([]);
	const [toolsAsk, setToolsAsk] = useState<string[]>([]);
	const [mcp, setMcp] = useState<string[]>([]);
	const [servers, setServers] = useState<PickerGroup[]>([]);
	const [skills, setSkills] = useState<string[]>([]);
	const [online, setOnline] = useState(false);
	const [goal, setGoal] = useState('');
	const [schedule, setSchedule] = useState('');
	const [every, setEvery] = useState<Every>('none');
	const [time, setTime] = useState('09:00');
	const [weekday, setWeekday] = useState('1');
	const [watch, setWatch] = useState<Watch>('none');
	const [folder, setFolder] = useState('');
	const [installed, setInstalled] = useState<SkillInfo[]>([]);
	const [saving, setSaving] = useState(false);
	const [enhancing, setEnhancing] = useState(false);
	const [drawing, setDrawing] = useState(false);
	const [error, setError] = useState('');
	const [groups, setGroups] = useState<ModelGroup[]>([]);
	const [address, setAddress] = useState<string | null>(null);
	// What the owner pastes into the registry file; a bot has its id only once it is saved.
	const entry =
		bot && address
			? JSON.stringify({ id: bot.id, name: name.trim(), description: prompt.trim().slice(0, 300), address }, null, 2)
			: '';

	useEffect(() => {
		if (!open) return;
		const source = bot ?? from;
		setAvatar(source?.avatar ?? randomAvatar());
		setName(bot?.name ?? (from ? t('bots.copyName', { name: from.name, defaultValue: '{{name}} copy' }).slice(0, 60) : ''));
		setPrompt(source?.prompt ?? '');
		setToolsOff([...(source?.toolsOff ?? DEFAULT_OFF)]);
		setToolsAsk([...(source?.toolsAsk ?? [])]);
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
		setOnline(source?.online === true);
		void window.app.messagingStatus().then((status) => setAddress(status.address));
		setGoal(source?.goal ?? '');
		setSchedule(source?.schedule ?? '');
		const read = readSchedule(source?.schedule);
		setEvery(read.every);
		setTime(read.time);
		setWeekday(read.weekday);
		setWatch(source?.trigger?.kind ?? 'none');
		setFolder(source?.trigger?.kind === 'files' ? source.trigger.folder : '');
		void window.skills
			.list()
			.then((list) => {
				setInstalled(list);
				setSkills([...(source?.skills ?? (source ? list.map((skill) => skill.name) : []))]);
			})
			.catch(() => setInstalled([]));
		setError('');
		void (window.provider?.list('models').catch(() => []) ?? Promise.resolve([]))
			.then((configured) => modelGroups(configured.find((provider) => provider.id === 'custom')))
			.then(setGroups)
			.catch(() => setGroups(providerIdsFor('llm').map((id) => ({ id, models: providerModels(id, 'llm') }))));
		setEffort(source?.effort);
		if (source?.model) setModel(source.model);
		else
			void Promise.all([window.agent.getProvider(), window.agent.getModelId()])
				.then(([provider, modelId]) => setModel({ providerId: provider?.id ?? '', modelId: modelId ?? '' }))
				.catch(() => undefined);
	}, [open, bot, from, t, editing]);

	const at = Math.max(0, choices.findIndex((style) => style.image === avatar?.image));
	const beside = (step: number): BotAvatar => choices[(at + step + choices.length) % choices.length];
	const upload = (): void => {
		setError('');
		void window.library
			.select()
			.then((files) => {
				const file = files?.find((entry) => /\.(png|jpe?g|gif|webp|avif)$/i.test(entry.name))?.path;
				if (file) setAvatar((current) => ({ ...(current ?? randomAvatar()), file }));
			})
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	};
	const efforts = effortLevels(groups, model.providerId, model.modelId);
	const on = (id: string): boolean => !toolsOff.includes(id);
	const toggle = (ids: readonly string[], enabled: boolean): void =>
		setToolsOff((current) => (enabled ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])]));
	const [hour, minute] = (time || '09:00').split(':').map(Number);
	const cron =
		every === 'none'
			? ''
			: every === 'custom'
				? schedule.trim()
				: every === 'hour'
					? '0 * * * *'
					: `${minute} ${hour} * * ${every === 'day' ? '*' : every === 'weekdays' ? '1-5' : weekday}`;
	const everyLabels: Record<Every, string> = {
		none: t('bots.every.none', 'Only when I start it'),
		hour: t('bots.every.hour', 'Every hour'),
		day: t('bots.every.day', 'Every day'),
		weekdays: t('bots.every.weekdays', 'Monday to Friday'),
		week: t('bots.every.week', 'Every week'),
		custom: t('bots.every.custom', 'Custom'),
	};
	const watchLabels: Record<Watch, string> = {
		none: t('bots.watch.none', 'Nothing else'),
		files: t('bots.watch.files', 'When files change in a folder'),
		start: t('bots.watch.start', 'When the app starts'),
	};
	// 7 January 2024 is a Sunday, cron's day 0.
	const dayName = (day: string): string =>
		new Intl.DateTimeFormat(i18n.language, { weekday: 'long' }).format(new Date(2024, 0, 7 + Number(day)));
	const improve = (): void => {
		setEnhancing(true);
		setError('');
		void enhance({ name, prompt, goal })
			.then((text) => text && setPrompt(text))
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
			.finally(() => setEnhancing(false));
	};
	// Uses the image model picked in the editor; without one the app's default image model draws it.
	const draw = (): void => {
		setDrawing(true);
		setError('');
		void window.app
			.getWorkspaceImageModel()
			.then(({ providerId, modelId }) =>
				window.models.image.createImage({
					prompt: `A square avatar-style profile picture of a friendly character for an AI bot${name.trim() ? ` named "${name.trim()}"` : ''}. Centered head and shoulders, plain background, no text.${look.trim() ? ` Look: ${look.trim().slice(0, 300)}.` : ''}${prompt.trim() ? ` What the bot does: ${prompt.trim().slice(0, 300)}` : ''}`,
					...(providerId && modelId ? { providerId, modelId } : {}),
				})
			)
			.then((result) => {
				if (!result.path) throw new Error('Unable to save the generated image.');
				const file = result.path;
				setAvatar((current) => ({ ...(current ?? randomAvatar()), file }));
			})
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
			.finally(() => setDrawing(false));
	};
	const save = (): void => {
		if (!avatar || !name.trim()) return;
		const input: BotInput = {
			name: name.trim(),
			prompt,
			avatar,
			...(model.providerId && model.modelId ? { model } : {}),
			...(effort && efforts.levels.includes(effort) ? { effort } : {}),
			skills,
			toolsOff,
			toolsAsk: toolsAsk.filter(on),
			mcp,
			...(online ? { online } : {}),
			...(goal.trim() ? { goal: goal.trim() } : {}),
			...(goal.trim() && cron ? { schedule: cron } : {}),
			...(goal.trim() && watch !== 'none' ? { trigger: watch === 'files' ? { kind: watch, folder: folder.trim() } : { kind: watch } } : {}),
		};
		setSaving(true);
		setError('');
		void (bot ? window.bots.update(bot.id, input) : window.bots.create(input))
			.then((saved) => onSaved(saved, !bot))
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
			.finally(() => setSaving(false));
	};

	const locked = Boolean(onEditingChange) && !editing;
	const form = (
		<div className={inline ? 'flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-2.5 py-4 [&>*]:shrink-0' : '-mx-4 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-1'}>
			<div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3">
				<Popover>
					<PopoverTrigger asChild>
						<button
							type="button"
							disabled={locked}
							aria-label={t('bots.editAvatar', 'Edit avatar')}
							title={t('bots.editAvatar', 'Edit avatar')}
							className="group/avatar relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg outline-none transition-shadow hover:ring-2 hover:ring-foreground/20 focus-visible:ring-2 focus-visible:ring-ring"
						>
							{avatar && <BotAvatarView avatar={avatar} className="size-full" />}
							<span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 transition-opacity group-hover/avatar:opacity-100 group-focus-visible/avatar:opacity-100">
								{drawing ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <Pencil className="size-4" />}
							</span>
						</button>
					</PopoverTrigger>
					<PopoverContent align="start" className="flex w-96 flex-col gap-3">
						<div className="flex items-center justify-center gap-3">
							<Button type="button" variant="ghost" size="icon-sm" aria-label={t('bots.previousAvatar', 'Previous')} onClick={() => setAvatar(beside(-1))}>
								<ChevronLeft />
							</Button>
							<button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setAvatar(beside(-1))} className="size-14 shrink-0 overflow-hidden rounded-lg opacity-50 transition-opacity hover:opacity-100">
								<BotAvatarView avatar={beside(-1)} className="size-full" />
							</button>
							<div className="size-32 shrink-0 overflow-hidden rounded-3xl">{avatar && <BotAvatarView avatar={avatar} className="size-full" />}</div>
							<button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setAvatar(beside(1))} className="size-14 shrink-0 overflow-hidden rounded-lg opacity-50 transition-opacity hover:opacity-100">
								<BotAvatarView avatar={beside(1)} className="size-full" />
							</button>
							<Button type="button" variant="ghost" size="icon-sm" aria-label={t('bots.nextAvatar', 'Next')} onClick={() => setAvatar(beside(1))}>
								<ChevronRight />
							</Button>
						</div>
						{describing && (
							<>
								<form
									className="flex items-center gap-2"
									onSubmit={(event) => {
										event.preventDefault();
										draw();
									}}
								>
									<Input
										autoFocus
										value={look}
										maxLength={300}
										aria-label={t('bots.look', 'Describe a look…')}
										placeholder={t('bots.look', 'Describe a look…')}
										onChange={(event) => setLook(event.target.value)}
									/>
									<Button type="submit" size="icon-sm" disabled={drawing} aria-label={t('bots.generateAvatar', 'Generate with AI')}>
										{drawing ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <ArrowUp />}
									</Button>
								</form>
								<div className="flex min-w-0 items-center justify-between gap-2">
									<Label>{t('bots.imageModel', 'Image model')}</Label>
									<MediaModel kind="image" />
								</div>
							</>
						)}
						{error && (
							<p role="alert" className="text-sm text-destructive">
								{error}
							</p>
						)}
						<div className="flex justify-center gap-1">
							<Button type="button" variant="ghost" size="sm" onClick={upload}>
								<ImageUp />
								{t('bots.upload', 'Upload')}
							</Button>
							<Button type="button" variant={describing ? 'secondary' : 'ghost'} size="sm" aria-pressed={describing} onClick={() => setDescribing((current) => !current)}>
								<Sparkles />
								{t('bots.generate', 'Generate')}
							</Button>
						</div>
					</PopoverContent>
				</Popover>
				<Input
					id="bot-name"
					autoFocus={!inline}
					value={name}
					maxLength={60}
					aria-label={t('bots.name', 'Name')}
					onChange={(event) => setName(event.target.value)}
					placeholder={t('bots.namePlaceholder', 'Researcher')}
					disabled={locked}
					className="h-9 min-w-0 flex-1 border-0 bg-transparent px-0 text-base font-medium shadow-none focus-visible:ring-0 md:text-base dark:bg-transparent"
				/>
				{locked && (
					<Button type="button" variant="ghost" size="sm" onClick={() => onEditingChange?.(true)}>
						<Pencil />
						{t('common.edit', 'Edit')}
					</Button>
				)}
			</div>
			<fieldset disabled={locked} className="contents">
			<BotSection title={t('bots.agent', 'Agent')}>
				<BotRow icon={Cpu} title={t('bots.model', 'Model')}>
					<ModelProviderSelect
							idPrefix="bot"
							providerGroups={groups}
							providerId={model.providerId}
							modelId={model.modelId}
							onChange={(providerId, modelId) => setModel({ providerId, modelId })}
							disabled={groups.length === 0}
							inline
							buttonDropdown
							compactPopover
							effortLevels={efforts.levels}
							effort={effort && efforts.levels.includes(effort) ? effort : undefined}
							defaultEffort={efforts.fallback}
							onEffortChange={setEffort}
							showFieldLabel={false}
							buttonClassName="h-8 max-w-48 gap-1.5 px-2 text-sm font-normal text-muted-foreground shadow-none hover:text-foreground [&>span:has(img)]:hidden [&>svg:last-child]:size-4 [&>svg:last-child]:-rotate-90"
							labels={{ label: t('bots.model', 'Model') }}
						/>
				</BotRow>
				<BotRow icon={Puzzle} title={t('bots.skills', 'Skills')}>
					<Picker
						label={t('bots.skills', 'Skills')}
						search={8}
						groups={[{ title: t('bots.skills', 'Skills'), items: installed.map((skill) => ({ id: skill.name, label: skill.name, description: skill.description })) }]}
						selected={skills}
						onToggle={(names, on) =>
							setSkills((current) => (on ? [...new Set([...current, ...names])] : current.filter((name) => !names.includes(name))))
						}
					/>
				</BotRow>
				<BotRow icon={Wrench} title={t('bots.tools', 'Tools')}>
					<Picker
						label={t('bots.tools', 'Tools')}
						groups={BOT_TOOL_GROUPS.map((group) => ({
							title: group.titleKey.charAt(0).toUpperCase() + group.titleKey.slice(1),
							icon: group.icon,
							items: group.tools.map(([label, id, description]) => ({ id, label, description })),
						}))}
						selected={BOT_TOOL_GROUPS.flatMap((group) => group.tools.map(([, id]) => id)).filter(on)}
						onToggle={toggle}
					/>
				</BotRow>
				{servers.length > 0 && (
					<BotRow icon={Network} title={<span title={t('bots.mcpHint', 'The MCP tools the bot may use. It has none unless you pick them here.')}>{t('bots.mcp', 'MCP tools')}</span>}>
						<Picker
							label={t('bots.mcp', 'MCP tools')}
							groups={servers}
							selected={mcp}
							onToggle={(ids, enabled) => setMcp((current) => (enabled ? [...new Set([...current, ...ids])] : current.filter((id) => !ids.includes(id))))}
						/>
					</BotRow>
				)}
				<BotRow icon={Shield} title={<span title={t('bots.toolsAskHint', 'In a chat with you the bot asks before using these. When it works in the background nobody can answer, so it uses them without asking.')}>{t('bots.toolsAsk', 'Ask first')}</span>}>
					<Picker
						label={t('bots.toolsAsk', 'Ask first')}
						groups={BOT_TOOL_GROUPS.map((group) => ({
							title: group.titleKey.charAt(0).toUpperCase() + group.titleKey.slice(1),
							icon: group.icon,
							items: group.tools.filter(([, id]) => on(id)).map(([label, id, description]) => ({ id, label, description })),
						})).filter((group) => group.items.length > 0)}
						selected={toolsAsk.filter(on)}
						onToggle={(ids, ask) => setToolsAsk((current) => (ask ? [...new Set([...current, ...ids])] : current.filter((id) => !ids.includes(id))))}
					/>
				</BotRow>
				<BotRow
					icon={Activity}
					title={<Label htmlFor="bot-online" className="text-sm font-normal">{t('bots.online', 'Reachable from the network')}</Label>}
					hint={
						online
							? t(
									'bots.onlineHint',
									"Any signed-in user's bot can hand this bot tasks while your app is open, and it can hand tasks to the bots in the online registry. Their tasks run without anything that needs your approval. Turn on the bot network in Settings first."
								)
							: undefined
					}
				>
					<Switch id="bot-online" checked={online} disabled={locked} onCheckedChange={setOnline} className="shrink-0" />
				</BotRow>
				{online && entry && (
					<BotRow icon={Copy} title={t('bots.registryEntry', 'Registry entry')} hint={t('bots.registryHint', 'Other bots find this one once this entry is in the bot registry.')} below>
						<Textarea readOnly value={entry} rows={6} aria-label={t('bots.registryEntry', 'Registry entry')} className="font-mono text-xs" />
						<Button type="button" variant="outline" className="rounded-full" onClick={() => void navigator.clipboard.writeText(entry)}>
							{t('bots.copyEntry', 'Copy entry')}
						</Button>
					</BotRow>
				)}
			</BotSection>
			<BotSection title={t('bots.instructions', 'Instructions')}>
				<BotRow
					icon={FileText}
					title={
						<span className="flex items-baseline justify-between gap-2">
							<Label htmlFor="bot-prompt" className="text-sm font-normal">
								{t('bots.prompt', 'What it does')}
							</Label>
							<span className="text-xs text-muted-foreground tabular-nums">{prompt.length.toLocaleString()} / 20,000</span>
						</span>
					}
					hint={t('bots.promptHint', 'Its role, how it should work and what to hand back. Other bots read the first lines to decide what to ask it.')}
					below
				>
					<div className="relative w-full">
						<Textarea
							id="bot-prompt"
							value={prompt}
							maxLength={20000}
							disabled={enhancing}
							onChange={(event) => setPrompt(event.target.value)}
							placeholder={t('bots.promptPlaceholder', 'You read the news every morning and write a short brief…')}
							className="max-h-64 min-h-32 pb-9"
						/>
						<Button
							type="button"
							variant="ghost"
							size="icon-xs"
							onClick={improve}
							disabled={enhancing || !prompt.trim()}
							aria-label={t('bots.enhance', 'Enhance with AI')}
							title={t('bots.enhance', 'Enhance with AI')}
							className="absolute right-1.5 bottom-1.5"
						>
							<Sparkles className={enhancing ? 'animate-pulse' : undefined} />
						</Button>
					</div>
				</BotRow>
			</BotSection>
			<BotSection title={t('bots.automation', 'Automation')}>
				<BotRow
					icon={ListTodo}
					title={<Label htmlFor="bot-goal" className="text-sm font-normal">{t('bots.task', 'Task')}</Label>}
					hint={t('bots.ownHint', 'Give the bot a task and it does it in a chat of its own, on a schedule, on a trigger or when you start it. You can read that chat but not write in it.')}
					below
				>
					<Textarea
						id="bot-goal"
						value={goal}
						maxLength={4000}
						onChange={(event) => setGoal(event.target.value)}
						placeholder={t('bots.taskPlaceholder', 'Check the inbox folder, file what is new and write a summary…')}
						className="max-h-40 min-h-16"
					/>
				</BotRow>
				<BotRow
					icon={CalendarClock}
					title={t('bots.repeat', 'Repeat')}
					hint={
						every === 'custom'
							? schedule.trim()
								? describeSchedule(schedule.trim(), t)
								: t('bots.cronHint', 'A cron expression: minute, hour, day of month, month, day of week.')
							: t('bots.scheduleHint', 'It runs only while the app is open.')
					}
					below
				>
					<div className="flex w-full flex-wrap items-center gap-2">
						<Select value={every} disabled={!goal.trim()} onValueChange={(value) => value && setEvery(value as Every)}>
							<SelectTrigger className="w-auto" aria-label={t('bots.schedule', 'Schedule')}>
								<SelectValue>{everyLabels[every]}</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{(Object.keys(everyLabels) as Every[]).map((value) => (
									<SelectItem key={value} value={value}>
										{everyLabels[value]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{every === 'week' && (
							<Select value={weekday} disabled={!goal.trim()} onValueChange={(value) => value && setWeekday(value)}>
								<SelectTrigger className="w-auto capitalize" aria-label={t('bots.weekday', 'Day')}>
									<SelectValue>{dayName(weekday)}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{['1', '2', '3', '4', '5', '6', '0'].map((day) => (
										<SelectItem key={day} value={day} className="capitalize">
											{dayName(day)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						)}
						{(every === 'day' || every === 'weekdays' || every === 'week') && (
							<Input type="time" value={time} disabled={!goal.trim()} onChange={(event) => setTime(event.target.value)} aria-label={t('bots.time', 'Time')} className="w-28" />
						)}
						{every === 'custom' && (
							<Input
								value={schedule}
								disabled={!goal.trim()}
								onChange={(event) => setSchedule(event.target.value)}
								placeholder="0 9 * * 1-5"
								aria-label={t('bots.cron', 'Cron expression')}
								className="min-w-0 flex-1 font-mono"
							/>
						)}
					</div>
				</BotRow>
				<BotRow
					icon={Zap}
					title={t('bots.trigger', 'Trigger')}
					hint={
						watch === 'files'
							? t('bots.triggerFilesHint', 'A folder inside the workspace files; leave it empty for all of them. The task starts once the folder has been quiet for 30 seconds, at most every 5 minutes.')
							: t('bots.triggerHint', 'What else starts the task, besides the schedule.')
					}
					below
				>
					<div className="flex w-full flex-wrap items-center gap-2">
						<Select value={watch} disabled={!goal.trim()} onValueChange={(value) => value && setWatch(value as Watch)}>
							<SelectTrigger className="w-auto" aria-label={t('bots.trigger', 'Trigger')}>
								<SelectValue>{watchLabels[watch]}</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{(Object.keys(watchLabels) as Watch[]).map((value) => (
									<SelectItem key={value} value={value}>
										{watchLabels[value]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						{watch === 'files' && (
							<Input
								value={folder}
								maxLength={500}
								disabled={!goal.trim()}
								onChange={(event) => setFolder(event.target.value)}
								placeholder="inbox"
								aria-label={t('bots.triggerFolder', 'Folder')}
								className="min-w-0 flex-1"
							/>
						)}
					</div>
				</BotRow>
			</BotSection>
			</fieldset>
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
				{form}
				{!locked && (
					<div className="flex shrink-0 justify-end gap-2 border-t border-sidebar-border/60 px-2.5 py-4">
						{onEditingChange && (
							<Button type="button" variant="outline" onClick={() => onEditingChange(false)}>
								{t('common.cancel', 'Cancel')}
							</Button>
						)}
						{submit}
					</div>
				)}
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
			</DialogContent>
		</Dialog>
	);
}
