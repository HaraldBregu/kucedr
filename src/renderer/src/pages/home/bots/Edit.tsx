import { useEffect, useState, type ReactElement } from 'react';
import { Palette, Shuffle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotAvatar, BotInput } from '@shared/bot';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { avatarStyles } from '@/components/app/bots/styles';
import { ModelProviderSelect } from '@/components/model-provider-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { modelGroups, type ModelGroup } from '../groups';
import { effortLevels } from '../effort/levels';
import type { ModelReasoningEffort } from '@shared/agent_types';
import type { SkillInfo } from '@shared/skills_types';
import { Picker } from './Picker';
import { ORDERED_AGENT_TOOL_GROUPS } from '../../settings/pages/assistant/tools/groups';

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

const randomAvatar = (): BotAvatar => {
	const styles = avatarStyles();
	return styles[Math.floor(Math.random() * styles.length)];
};

// Creates a bot, or edits one when bot is given.
export function BotEdit({
	open,
	bot,
	onOpenChange,
	onSaved,
}: {
	readonly open: boolean;
	readonly bot?: Bot;
	readonly onOpenChange: (open: boolean) => void;
	readonly onSaved: (bot: Bot, created: boolean) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [avatar, setAvatar] = useState<BotAvatar>();
	const [picking, setPicking] = useState(false);
	const [choices, setChoices] = useState<BotAvatar[]>([]);
	const [name, setName] = useState('');
	const [prompt, setPrompt] = useState('');
	const [model, setModel] = useState({ providerId: '', modelId: '' });
	const [effort, setEffort] = useState<ModelReasoningEffort>();
	const [toolsOff, setToolsOff] = useState<string[]>([]);
	const [skills, setSkills] = useState<string[]>([]);
	const [online, setOnline] = useState(false);
	const [installed, setInstalled] = useState<SkillInfo[]>([]);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	const [groups, setGroups] = useState<ModelGroup[]>([]);

	useEffect(() => {
		if (!open) return;
		setAvatar(bot?.avatar ?? randomAvatar());
		setName(bot?.name ?? '');
		setPrompt(bot?.prompt ?? '');
		setToolsOff([...(bot?.toolsOff ?? DEFAULT_OFF)]);
		setOnline(bot?.online === true);
		void window.skills
			.list()
			.then((list) => {
				setInstalled(list);
				setSkills([...(bot?.skills ?? (bot ? list.map((skill) => skill.name) : []))]);
			})
			.catch(() => setInstalled([]));
		setError('');
		void (window.provider?.list('models').catch(() => []) ?? Promise.resolve([]))
			.then((configured) => modelGroups(configured.find((provider) => provider.id === 'custom')))
			.then(setGroups)
			.catch(() => setGroups(providerIdsFor('llm').map((id) => ({ id, models: providerModels(id, 'llm') }))));
		setEffort(bot?.effort);
		if (bot?.model) setModel(bot.model);
		else
			void Promise.all([window.agent.getProvider(), window.agent.getModelId()])
				.then(([provider, modelId]) => setModel({ providerId: provider?.id ?? '', modelId: modelId ?? '' }))
				.catch(() => undefined);
	}, [open, bot]);

	const shuffle = (): void => setAvatar(randomAvatar());
	const efforts = effortLevels(groups, model.providerId, model.modelId);
	const on = (id: string): boolean => !toolsOff.includes(id);
	const toggle = (ids: readonly string[], enabled: boolean): void =>
		setToolsOff((current) => (enabled ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])]));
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
			...(online ? { online } : {}),
		};
		setSaving(true);
		setError('');
		void (bot ? window.bots.update(bot.id, input) : window.bots.create(input))
			.then((saved) => onSaved(saved, !bot))
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
			.finally(() => setSaving(false));
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{bot ? t('bots.edit', 'Edit bot') : t('bots.new', 'New bot')}</DialogTitle>
					<DialogDescription>{t('bots.description', 'A bot is an agent with its own prompt, model, tools and chats.')}</DialogDescription>
				</DialogHeader>
				<div className="flex gap-4">
					<div className="flex shrink-0 flex-col items-center gap-1.5">
						<button
							type="button"
							onClick={shuffle}
							aria-label={t('bots.shuffle', 'Shuffle')}
							title={t('bots.shuffle', 'Shuffle')}
							className="flex size-20 items-center justify-center rounded-xl border bg-muted/40 p-2.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
						>
							{avatar && <BotAvatarView avatar={avatar} className="size-full" />}
						</button>
						<div className="flex items-center gap-0.5">
							<Popover open={picking} onOpenChange={(next) => { if (next) setChoices(avatarStyles()); setPicking(next); }}>
								<PopoverTrigger asChild>
									<Button type="button" variant="ghost" size="xs">
										<Palette />
										{t('bots.chooseAvatar', 'Choose')}
									</Button>
								</PopoverTrigger>
								<PopoverContent align="start" className="w-72">
									<div role="radiogroup" aria-label={t('bots.avatar', 'Avatar')} className="grid grid-cols-4 gap-2">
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
												className="flex aspect-square items-center justify-center rounded-md border bg-muted/40 p-2 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
											>
												<BotAvatarView avatar={style} className="size-full" />
											</button>
										))}
									</div>
									<Button type="button" variant="ghost" size="xs" className="mt-2 w-full" onClick={() => setChoices(avatarStyles())}>
										<Shuffle />
										{t('bots.moreAvatars', 'More')}
									</Button>
								</PopoverContent>
							</Popover>
							<Button type="button" variant="ghost" size="icon-xs" onClick={shuffle} aria-label={t('bots.shuffle', 'Shuffle')} title={t('bots.shuffle', 'Shuffle')}>
								<Shuffle />
							</Button>
						</div>
					</div>
					<div className="flex min-w-0 flex-1 flex-col gap-3">
						<Field>
							<Label htmlFor="bot-name">{t('bots.name', 'Name')}</Label>
							<Input id="bot-name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder={t('bots.namePlaceholder', 'Researcher')} />
						</Field>
						<Field className="flex-1">
							<Label htmlFor="bot-prompt">{t('bots.prompt', 'What it does')}</Label>
							<Textarea
								id="bot-prompt"
								value={prompt}
								maxLength={20000}
								onChange={(event) => setPrompt(event.target.value)}
								placeholder={t('bots.promptPlaceholder', 'You read the news every morning and write a short brief…')}
								className="min-h-20 flex-1 resize-none"
							/>
						</Field>
					</div>
				</div>
				<Field>
					<Label>{t('bots.model', 'Model')}</Label>
					<div className="flex">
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
							buttonClassName="h-9 min-w-0 max-w-72 rounded-md bg-muted px-3 text-sm text-foreground shadow-none hover:bg-muted/80"
							labels={{ label: t('bots.model', 'Model') }}
						/>
					</div>
				</Field>
				<Field>
					<Label>{t('bots.skills', 'Skills')}</Label>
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
				</Field>
				<Field>
					<Label>{t('bots.tools', 'Tools')}</Label>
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
				</Field>
				<Field orientation="horizontal">
					<Switch id="bot-online" checked={online} onCheckedChange={setOnline} />
					<div className="flex flex-col gap-0.5">
						<Label htmlFor="bot-online">{t('bots.online', "Reachable by my contacts' bots")}</Label>
						<p className="text-sm text-muted-foreground">
							{t(
								'bots.onlineHint',
								'Agents of the contacts you accepted in Messaging can hand this bot tasks, and it can hand tasks to their bots. Their tasks run without anything that needs your approval.'
							)}
						</p>
					</div>
				</Field>
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}
				<DialogFooter>
					<DialogClose render={<Button variant="outline">{t('common.cancel', 'Cancel')}</Button>} />
					<Button type="button" onClick={save} disabled={saving || !name.trim() || !avatar}>
						{bot ? t('common.save', 'Save') : t('bots.create', 'Create')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
