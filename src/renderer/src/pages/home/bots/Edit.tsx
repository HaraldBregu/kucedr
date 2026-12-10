import { useEffect, useState, type ReactElement } from 'react';
import { Shuffle } from 'lucide-react';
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
import { Toggle } from '@/components/ui/toggle';
import { Textarea } from '@/components/ui/textarea';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { cn } from '@/lib/utils';
import { ORDERED_AGENT_TOOL_GROUPS } from '../../settings/pages/assistant/tools/groups';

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
	const [styles, setStyles] = useState<BotAvatar[]>([]);
	const [avatar, setAvatar] = useState<BotAvatar>();
	const [name, setName] = useState('');
	const [prompt, setPrompt] = useState('');
	const [model, setModel] = useState({ providerId: '', modelId: '' });
	const [toolsOff, setToolsOff] = useState<string[]>([]);
	const [query, setQuery] = useState('');
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	const groups = providerIdsFor('llm').map((id) => ({ id, models: providerModels(id, 'llm') }));

	useEffect(() => {
		if (!open) return;
		const next = avatarStyles();
		setStyles(bot ? [bot.avatar, ...next.slice(1)] : next);
		setAvatar(bot?.avatar ?? next[Math.floor(Math.random() * next.length)]);
		setName(bot?.name ?? '');
		setPrompt(bot?.prompt ?? '');
		setToolsOff([...(bot?.toolsOff ?? [])]);
		setQuery('');
		setError('');
		if (bot?.model) setModel(bot.model);
		else
			void Promise.all([window.agent.getProvider(), window.agent.getModelId()])
				.then(([provider, modelId]) => setModel({ providerId: provider?.id ?? '', modelId: modelId ?? '' }))
				.catch(() => undefined);
	}, [open, bot]);

	const on = (id: string): boolean => !toolsOff.includes(id);
	const toggle = (ids: readonly string[], enabled: boolean): void =>
		setToolsOff((current) => (enabled ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])]));
	const needle = query.trim().toLowerCase();
	// System tools (profile, memory, asking the user, the app) stay on for every bot and are not offered.
	const shown = ORDERED_AGENT_TOOL_GROUPS.filter((group) => group.titleKey !== 'system').map((group) => ({
		...group,
		tools: group.tools.filter(([title, id]) => !needle || `${title} ${id}`.toLowerCase().includes(needle)),
	})).filter((group) => group.tools.length > 0);

	const save = (): void => {
		if (!avatar || !name.trim()) return;
		const input: BotInput = {
			name: name.trim(),
			prompt,
			avatar,
			...(model.providerId && model.modelId ? { model } : {}),
			toolsOff,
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
			<DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-4xl">
				<DialogHeader>
					<DialogTitle>{bot ? t('bots.edit', 'Edit bot') : t('bots.new', 'New bot')}</DialogTitle>
					<DialogDescription>{t('bots.description', 'A bot is an agent with its own prompt, model, tools and chats.')}</DialogDescription>
				</DialogHeader>
				<div className="grid gap-4 sm:grid-cols-2">
					<div className="grid content-start gap-4">
						<Field>
							<div className="flex items-center justify-between">
								<Label>{t('bots.avatar', 'Avatar')}</Label>
								<Button type="button" variant="ghost" size="xs" onClick={() => setStyles(avatarStyles())}>
									<Shuffle />
									{t('bots.shuffle', 'Shuffle')}
								</Button>
							</div>
							<div role="radiogroup" aria-label={t('bots.avatar', 'Avatar')} className="grid grid-cols-12 gap-1">
								{styles.map((style, index) => {
									const selected = JSON.stringify(style) === JSON.stringify(avatar);
									return (
										<button
											key={index}
											type="button"
											role="radio"
											aria-checked={selected}
											aria-label={t('bots.avatarOption', { count: index + 1, defaultValue: 'Style {{count}}' })}
											onClick={() => setAvatar(style)}
											className={cn(
												'flex aspect-square items-center justify-center rounded-md border bg-muted/40 p-0.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
												selected && 'border-primary ring-2 ring-primary'
											)}
										>
											<BotAvatarView avatar={style} className="size-full" />
										</button>
									);
								})}
							</div>
						</Field>
						<Field>
							<Label htmlFor="bot-name">{t('bots.name', 'Name')}</Label>
							<Input id="bot-name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder={t('bots.namePlaceholder', 'Researcher')} />
						</Field>
						<Field>
							<Label>{t('bots.model', 'Model')}</Label>
							<ModelProviderSelect
								idPrefix="bot"
								providerGroups={groups}
								providerId={model.providerId}
								modelId={model.modelId}
								onChange={(providerId, modelId) => setModel({ providerId, modelId })}
								disabled={groups.length === 0}
								showFieldLabel={false}
								labels={{ label: t('bots.model', 'Model') }}
							/>
						</Field>
					</div>
					<Field className="min-h-40">
						<Label htmlFor="bot-prompt">{t('bots.prompt', 'System prompt')}</Label>
						<Textarea
							id="bot-prompt"
							value={prompt}
							maxLength={20000}
							onChange={(event) => setPrompt(event.target.value)}
							placeholder={t('bots.promptPlaceholder', 'You read the news every morning and write a short brief…')}
							className="flex-1 resize-none"
						/>
					</Field>
				</div>
				<Field>
					<div className="flex items-center justify-between gap-2">
						<Label>{t('bots.tools', 'Tools')}</Label>
						<Input
							type="search"
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							placeholder={t('bots.searchTools', 'Search tools')}
							aria-label={t('bots.searchTools', 'Search tools')}
							className="h-7 max-w-52"
						/>
					</div>
					<div className="grid gap-1.5">
						{shown.map((group) => {
							const ids = group.tools.map(([, id]) => id);
							const Icon = group.icon;
							const title = group.titleKey.charAt(0).toUpperCase() + group.titleKey.slice(1);
							return (
								<div key={group.titleKey} className="flex flex-wrap items-center gap-1.5">
									<Toggle
										variant="outline"
										pressed={ids.every(on)}
										onPressedChange={(pressed) => toggle(ids, pressed)}
										aria-label={t('bots.toggleGroup', { group: title, defaultValue: 'All {{group}} tools' })}
										className={cn('h-7 min-w-0 rounded-full border-dashed px-2.5 text-xs text-muted-foreground data-[pressed]:border-solid data-[pressed]:border-primary/60 data-[pressed]:bg-primary/10 data-[pressed]:text-foreground', 'font-semibold')}
									>
										<Icon />
										{title}
									</Toggle>
									{group.tools.map(([toolTitle, id, description]) => (
										<Toggle
											key={id}
											variant="outline"
											pressed={on(id)}
											onPressedChange={(pressed) => toggle([id], pressed)}
											title={description}
											className={cn('h-7 min-w-0 rounded-full border-dashed px-2.5 text-xs text-muted-foreground data-[pressed]:border-solid data-[pressed]:border-primary/60 data-[pressed]:bg-primary/10 data-[pressed]:text-foreground', 'font-normal')}
										>
											{toolTitle}
										</Toggle>
									))}
								</div>
							);
						})}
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
