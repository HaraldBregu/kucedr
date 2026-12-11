import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { ChevronRight, Loader2, Shuffle, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotAvatar, BotInput } from '@shared/bot';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { avatarStyles } from '@/components/app/bots/styles';
import { ModelProviderSelect } from '@/components/model-provider-select';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemTitle } from '@/components/ui/item';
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
import { Picker } from './Picker';
import { enhance } from './enhance';
import { describeSchedule } from '../../settings/pages/tasks/schedule';
import { ORDERED_AGENT_TOOL_GROUPS } from '../../settings/pages/assistant/tools/groups';
import { SettingsPanel } from '../../settings/components';

// System tools (profile, memory, asking the user, the app) stay on for every bot and are not offered.
// The skill tool follows the skills picked below, so it is not offered either.
// Search web is listed on its own in Settings, so it joins the web group here.
const BOT_TOOL_GROUPS = ORDERED_AGENT_TOOL_GROUPS.filter((group) => group.titleKey !== 'system' && group.titleKey !== 'skills').map((group) =>
	group.titleKey === 'web'
		? { ...group, tools: [['Search web', 'search_web', 'Searches the web for current information.'] as const, ...group.tools] }
		: group
);

// A new bot starts with only the core tools on.
const DEFAULT_OFF = BOT_TOOL_GROUPS.filter((group) => group.titleKey !== 'core').flatMap((group) => group.tools.map(([, id]) => id));

type Every = 'none' | 'hour' | 'day' | 'weekdays' | 'week' | 'custom';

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

// Creates a bot, or edits one when bot is given, or creates a copy of from; inline, the form sits in the page instead of a dialog.
export function BotEdit({
	open,
	bot,
	from,
	inline,
	onOpenChange,
	onSaved,
	children,
}: {
	readonly open: boolean;
	readonly bot?: Bot;
	readonly from?: Bot;
	readonly inline?: boolean;
	readonly onOpenChange?: (open: boolean) => void;
	readonly onSaved: (bot: Bot, created: boolean) => void;
	// Shown at the end of the form.
	readonly children?: ReactNode;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const [avatar, setAvatar] = useState<BotAvatar>();
	const [picking, setPicking] = useState(false);
	const [choices, setChoices] = useState<BotAvatar[]>([]);
	const [name, setName] = useState('');
	const [prompt, setPrompt] = useState('');
	const [model, setModel] = useState({ providerId: '', modelId: '' });
	const [effort, setEffort] = useState<ModelReasoningEffort>();
	const [toolsOff, setToolsOff] = useState<string[]>([]);
	const [toolsAsk, setToolsAsk] = useState<string[]>([]);
	const [skills, setSkills] = useState<string[]>([]);
	const [online, setOnline] = useState(false);
	const [goal, setGoal] = useState('');
	const [schedule, setSchedule] = useState('');
	const [every, setEvery] = useState<Every>('none');
	const [time, setTime] = useState('09:00');
	const [weekday, setWeekday] = useState('1');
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
		setOnline(source?.online === true);
		void window.app.messagingStatus().then((status) => setAddress(status.address));
		setGoal(source?.goal ?? '');
		setSchedule(source?.schedule ?? '');
		const read = readSchedule(source?.schedule);
		setEvery(read.every);
		setTime(read.time);
		setWeekday(read.weekday);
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
	}, [open, bot, from, t]);

	const shuffle = (): void => setAvatar(randomAvatar());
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
					prompt: `A square avatar-style profile picture of a friendly character for an AI bot${name.trim() ? ` named "${name.trim()}"` : ''}. Centered head and shoulders, plain background, no text.${prompt.trim() ? ` What the bot does: ${prompt.trim().slice(0, 300)}` : ''}`,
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
			...(online ? { online } : {}),
			...(goal.trim() ? { goal: goal.trim() } : {}),
			...(goal.trim() && cron ? { schedule: cron } : {}),
		};
		setSaving(true);
		setError('');
		void (bot ? window.bots.update(bot.id, input) : window.bots.create(input))
			.then((saved) => onSaved(saved, !bot))
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
			.finally(() => setSaving(false));
	};

	// One setting: a settings item in the sidebar, a plain field in the dialog.
	const row = (label: ReactNode, control: ReactNode, hint?: ReactNode): ReactElement =>
		inline ? (
			<Item className="border-b border-border/60 p-4 last:border-b-0">
				<ItemContent className="min-w-0 flex-col items-start gap-0.5">
					<ItemTitle>{label}</ItemTitle>
					{hint && <p className="text-xs text-muted-foreground">{hint}</p>}
				</ItemContent>
				<ItemActions className="w-full flex-none [&>*]:min-w-0 [&>*]:flex-1">{control}</ItemActions>
			</Item>
		) : (
			<Field>
				{label}
				{control}
				{hint && <p className="text-xs text-muted-foreground">{hint}</p>}
			</Field>
		);
	// In the sidebar the settings are grouped in cards, as on the settings pages.
	const card = (node: ReactNode): ReactNode => (inline ? <SettingsPanel>{node}</SettingsPanel> : node);
	const form = (
		<div className={inline ? 'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4' : '-mx-4 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-1'}>
			{card(<div className={inline ? 'flex items-end gap-3 p-4' : 'flex items-end gap-3'}>
				<div className="relative shrink-0">
					<Popover open={picking} onOpenChange={(next) => { if (next) setChoices(avatarStyles()); setPicking(next); }}>
						<PopoverTrigger asChild>
							<button
								type="button"
								aria-label={t('bots.chooseAvatar', 'Choose avatar')}
								title={t('bots.chooseAvatar', 'Choose avatar')}
								className="flex size-14 items-center justify-center rounded-md outline-none ring-1 ring-foreground/10 transition-shadow hover:ring-2 hover:ring-foreground/20 focus-visible:ring-2 focus-visible:ring-ring"
							>
								{avatar && <BotAvatarView avatar={avatar} className="size-full" />}
							</button>
						</PopoverTrigger>
						<PopoverContent align="start" className="w-72">
							<div role="radiogroup" aria-label={t('bots.avatar', 'Avatar')} className="grid grid-cols-5 gap-2">
								{choices.map((style, index) => (
									<button
										key={index}
										type="button"
										role="radio"
										aria-checked={false}
										aria-label={t('bots.avatarOption', { count: index + 1, defaultValue: 'Style {{count}}' })}
										onClick={() => {
											setAvatar(style);
											setPicking(false);
										}}
										className="flex aspect-square items-center justify-center rounded-md outline-none transition-shadow hover:ring-2 hover:ring-foreground/20 focus-visible:ring-2 focus-visible:ring-ring"
									>
										<BotAvatarView avatar={style} className="size-full" />
									</button>
								))}
							</div>
						</PopoverContent>
					</Popover>
					<Button
						type="button"
						variant="secondary"
						size="icon-xs"
						onClick={shuffle}
						aria-label={t('bots.shuffle', 'Shuffle')}
						title={t('bots.shuffle', 'Shuffle')}
						className="absolute -right-1.5 -bottom-1.5 size-5 rounded-full shadow-sm ring-2 ring-popover [&_svg]:size-2.5"
					>
						<Shuffle />
					</Button>
					<Button
						type="button"
						variant="secondary"
						size="icon-xs"
						onClick={draw}
						disabled={drawing}
						aria-label={t('bots.generateAvatar', 'Generate avatar with AI')}
						title={t('bots.generateAvatar', 'Generate avatar with AI')}
						className="absolute -top-1.5 -right-1.5 size-5 rounded-full shadow-sm ring-2 ring-popover [&_svg]:size-2.5"
					>
						{drawing ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Sparkles />}
					</Button>
				</div>
				<div className="flex min-w-0 flex-1 flex-col gap-3">
					<Field>
						<Label htmlFor="bot-name">{t('bots.name', 'Name')}</Label>
						<Input id="bot-name" autoFocus value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder={t('bots.namePlaceholder', 'Researcher')} />
					</Field>
				</div>
			</div>)}
			{card(<>
			{row(
				<div className="flex items-baseline justify-between gap-2">
					<Label htmlFor="bot-prompt">{t('bots.prompt', 'What it does')}</Label>
					<span className="text-xs text-muted-foreground tabular-nums">{prompt.length.toLocaleString()} / 20,000</span>
				</div>,
				<div className="relative">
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
				</div>,
				t('bots.promptHint', 'Its role, how it should work and what to hand back. Other bots read the first lines to decide what to ask it.')
			)}
			{row(
				<Label>{t('bots.model', 'Model')}</Label>,
				<div className="flex [&>*]:w-full">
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
						buttonClassName="h-9 w-full justify-start gap-2 rounded-md border border-input bg-transparent px-3 text-sm font-normal text-foreground shadow-none hover:bg-accent [&>svg:last-child]:ml-auto"
						labels={{ label: t('bots.model', 'Model') }}
					/>
				</div>
			)}
			{row(
				<Label>{t('bots.skills', 'Skills')}</Label>,
				<Picker
					label={t('bots.skills', 'Skills')}
					search={8}
					empty={installed.length === 0 ? t('bots.noSkills', 'No skills installed yet.') : t('bots.noneSelected', 'None selected')}
					groups={[{ title: t('bots.skills', 'Skills'), items: installed.map((skill) => ({ id: skill.name, label: skill.name, description: skill.description })) }]}
					selected={skills}
					onToggle={(names, on) =>
						setSkills((current) => (on ? [...new Set([...current, ...names])] : current.filter((name) => !names.includes(name))))
					}
				/>
			)}
			{row(
				<Label>{t('bots.tools', 'Tools')}</Label>,
				<Picker
					label={t('bots.tools', 'Tools')}
					empty={t('bots.noneSelected', 'None selected')}
					groups={BOT_TOOL_GROUPS.map((group) => ({
						title: group.titleKey.charAt(0).toUpperCase() + group.titleKey.slice(1),
						icon: group.icon,
						items: group.tools.map(([label, id, description]) => ({ id, label, description })),
					}))}
					selected={BOT_TOOL_GROUPS.flatMap((group) => group.tools.map(([, id]) => id)).filter(on)}
					onToggle={toggle}
				/>
			)}
			{row(
				<Label>{t('bots.toolsAsk', 'Ask first')}</Label>,
				<Picker
					label={t('bots.toolsAsk', 'Ask first')}
					empty={t('bots.toolsAskNone', 'None, every tool runs without asking')}
					groups={BOT_TOOL_GROUPS.map((group) => ({
						title: group.titleKey.charAt(0).toUpperCase() + group.titleKey.slice(1),
						icon: group.icon,
						items: group.tools.filter(([, id]) => on(id)).map(([label, id, description]) => ({ id, label, description })),
					})).filter((group) => group.items.length > 0)}
					selected={toolsAsk.filter(on)}
					onToggle={(ids, ask) => setToolsAsk((current) => (ask ? [...new Set([...current, ...ids])] : current.filter((id) => !ids.includes(id))))}
				/>,
				t('bots.toolsAskHint', 'In a chat with you the bot asks before using these. In a task nobody can answer, so they are refused.')
			)}
			</>)}
			{card(<Collapsible className={inline ? undefined : 'rounded-lg border'}>
				<CollapsibleTrigger className={`group/advanced flex w-full items-center justify-between gap-4 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring ${inline ? 'p-4' : 'p-3'}`}>
					<span className="flex flex-col gap-0.5">
						<span className="text-sm font-medium">{t('bots.advanced', 'Advanced')}</span>
						<span className="text-xs text-muted-foreground">
							{t('bots.ownHint', 'Give the bot a task and it does it in a chat of its own, on a schedule or when you start it, using the tools it may use without asking.')}
						</span>
					</span>
					<ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/advanced:rotate-90" />
				</CollapsibleTrigger>
				<CollapsibleContent>
					<div className={inline ? 'flex flex-col border-t border-border/60' : 'flex flex-col gap-3 px-3 pb-3'}>
					{row(
						<Label htmlFor="bot-goal">{t('bots.task', 'Task')}</Label>,
						<Textarea
							id="bot-goal"
							value={goal}
							maxLength={4000}
							onChange={(event) => setGoal(event.target.value)}
							placeholder={t('bots.taskPlaceholder', 'Check the inbox folder, file what is new and write a summary…')}
							className="max-h-40 min-h-16"
						/>
					)}
					{row(
						<Label>{t('bots.schedule', 'Schedule')}</Label>,
						<div className="flex flex-wrap items-center gap-2">
							<Select value={every} disabled={!goal.trim()} onValueChange={(value) => value && setEvery(value as Every)}>
								<SelectTrigger className="w-52" aria-label={t('bots.schedule', 'Schedule')}>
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
									<SelectTrigger className="w-36 capitalize" aria-label={t('bots.weekday', 'Day')}>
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
								<Input
									type="time"
									value={time}
									disabled={!goal.trim()}
									onChange={(event) => setTime(event.target.value)}
									aria-label={t('bots.time', 'Time')}
									className="w-28"
								/>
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
						</div>,
						<>
							{every === 'custom'
								? schedule.trim()
									? describeSchedule(schedule.trim(), t)
									: t('bots.cronHint', 'A cron expression: minute, hour, day of month, month, day of week.')
								: t('bots.scheduleHint', 'It runs only while the app is open.')}
						</>
					)}
					</div>
				</CollapsibleContent>
			</Collapsible>)}
			{card(<div className={inline ? 'flex flex-col gap-3 p-4' : 'flex flex-col gap-3 rounded-lg border p-3'}>
				<div className="flex items-start justify-between gap-4">
					<div className="flex flex-col gap-0.5">
						<Label htmlFor="bot-online">{t('bots.online', 'Reachable from the network')}</Label>
						<p className="text-xs text-muted-foreground">
							{t(
								'bots.onlineHint',
								"Any signed-in user's bot can hand this bot tasks while your app is open, and it can hand tasks to the bots in the online registry. Their tasks run without anything that needs your approval. Turn on the bot network in Settings first."
							)}
						</p>
					</div>
					<Switch id="bot-online" checked={online} onCheckedChange={setOnline} className="shrink-0" />
				</div>
				{online && entry && (
					<div className="flex flex-col gap-2">
						<p className="text-xs text-muted-foreground">
							{t('bots.registryHint', 'Other bots find this one once this entry is in the bot registry.')}
						</p>
						<Textarea readOnly value={entry} rows={6} aria-label={t('bots.registryEntry', 'Registry entry')} className="font-mono text-xs" />
						<Button type="button" variant="outline" className="self-start" onClick={() => void navigator.clipboard.writeText(entry)}>
							{t('bots.copyEntry', 'Copy entry')}
						</Button>
					</div>
				)}
			</div>
			{inline && children ? <div className="p-4">{children}</div> : children}
			{error && (
				<p role="alert" className={inline ? 'p-4 text-sm text-destructive' : 'text-sm text-destructive'}>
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
				<div className="flex shrink-0 justify-end gap-2 border-t border-sidebar-border/60 p-4">
					{onOpenChange && (
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							{t('common.cancel', 'Cancel')}
						</Button>
					)}
					{submit}
				</div>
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
