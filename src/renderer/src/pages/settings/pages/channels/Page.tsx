import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Radio } from 'lucide-react';
import { CHANNEL_TOOLS, LINK_CODE_MS, type ChannelInfo, type ChannelsState } from '@shared/channel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Item, ItemActions, ItemContent, ItemTitle } from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import {
	SettingsEmptyState,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';
import { ORDERED_AGENT_TOOL_GROUPS } from '../assistant/tools/groups';

// The main chat's tools a channel may have, by group.
const TOOLS = ORDERED_AGENT_TOOL_GROUPS.map((group) => ({
	title: group.titleKey.charAt(0).toUpperCase() + group.titleKey.slice(1),
	icon: group.icon,
	items: [...(group.titleKey === 'web' ? [['Search web', 'search_web', 'Searches the web.'] as const] : []), ...group.tools]
		.filter(([, id]) => CHANNEL_TOOLS.includes(id))
		.map(([label, id, description]) => ({ id, label, description })),
})).filter((group) => group.items.length > 0);

export default function ChannelsSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [state, setState] = useState<ChannelsState | null>(null);
	const [error, setError] = useState('');
	const [drafts, setDrafts] = useState<Record<string, string>>({});
	const [editing, setEditing] = useState<string[]>([]);
	const [codes, setCodes] = useState<Record<string, { code: string; links: number } | undefined>>({});
	useEffect(() => {
		const load = (): void => void window.app.channelsState().then(setState);
		load();
		return window.app.onChannelsChanged(load);
	}, []);
	const run = (action: () => Promise<ChannelsState | void>): void => {
		setError('');
		void action()
			.then((next) => next && setState(next))
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
	};
	const status = (channel: ChannelInfo): string =>
		channel.state === 'ready'
			? t('settings.channels.ready', { account: channel.account ?? channel.title })
			: channel.state === 'off'
				? t('settings.channels.off')
				: (channel.error ?? t('settings.channels.starting'));

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.channels.title')} description={t('settings.channels.description')} />
			<SettingsNotice>{t('settings.channels.notice')}</SettingsNotice>
			{error ? <SettingsNotice variant="destructive">{error}</SettingsNotice> : null}
			{state?.channels.length === 0 ? (
				<SettingsEmptyState
					icon={Radio}
					title={t('settings.channels.empty')}
					description={t('settings.channels.emptyDescription')}
				>
					<Button size="sm" onClick={() => navigate('/settings/plugins')}>
						{t('settings.channels.browse')}
					</Button>
				</SettingsEmptyState>
			) : null}
			{state?.channels.map((channel) => {
				const ready = channel.settings.every((setting) => setting.set || !setting.required);
				const account = channel.account ?? channel.title;
				const shown = codes[channel.id];
				const code = shown && channel.links.length <= shown.links ? shown.code : undefined;
				return (
					<SettingsSection
						key={channel.id}
						title={channel.title}
						description={channel.description}
						action={
							<Switch
								checked={channel.enabled}
								disabled={!ready && !channel.enabled}
								aria-label={t('settings.channels.enable', { name: channel.title })}
								onCheckedChange={(checked) => run(() => window.app.channelsEnable(channel.id, checked))}
							/>
						}
					>
						<SettingsPanel>
							<SettingsRow
								title={t('settings.channels.status')}
								description={`${status(channel)} ${t('settings.channels.hosts', { hosts: channel.hosts.join(', ') })}`}
							/>
							{channel.settings.map((setting) => {
								const field = `${channel.id}/${setting.key}`;
								const open = !setting.set || editing.includes(field);
								return (
									<SettingsRow
										key={setting.key}
										title={setting.title}
										description={setting.description}
										actionClassName="w-auto justify-end"
										actions={
											open ? (
												<form
													className="flex items-center gap-1.5"
													onSubmit={(event) => {
														event.preventDefault();
														const value = drafts[field]?.trim();
														if (!value) return;
														run(async () => {
															await window.plugins.saveSettings(channel.id, setting.key, value);
															setDrafts((current) => ({ ...current, [field]: '' }));
															setEditing((current) => current.filter((item) => item !== field));
															// Switching it on again restarts the channel with the new value.
															return channel.enabled ? window.app.channelsEnable(channel.id, true) : window.app.channelsState();
														});
													}}
												>
													<Input
														type={setting.secret ? 'password' : 'text'}
														autoComplete="off"
														aria-label={setting.title}
														className="w-56"
														value={drafts[field] ?? ''}
														onChange={(event) => setDrafts((current) => ({ ...current, [field]: event.target.value }))}
													/>
													<Button type="submit" size="sm" disabled={!drafts[field]?.trim()}>
														{t('settings.channels.save')}
													</Button>
												</form>
											) : (
												<Button variant="outline" size="sm" onClick={() => setEditing((current) => [...current, field])}>
													{t('settings.channels.change')}
												</Button>
											)
										}
									/>
								);
							})}
							{channel.setup ? (
								<SettingsRow
									title={t('settings.channels.setup')}
									description={channel.setup}
									actionClassName="w-auto justify-end"
									actions={
										<Button variant="outline" size="sm" onClick={() => void window.app.openExternalUrl(channel.setup!)}>
											{t('settings.channels.open')}
										</Button>
									}
								/>
							) : null}
							<SettingsRow
								title={t('settings.channels.link')}
								description={
									channel.state !== 'ready'
										? t('settings.channels.linkOff')
										: code
											? t('settings.channels.code', { code, account })
											: channel.links.length
												? t('settings.channels.linkMore', { account })
												: t('settings.channels.linkDescription', { account })
								}
								actionClassName="w-auto justify-end"
								actions={
									<Button
										variant="outline"
										size="sm"
										disabled={channel.state !== 'ready'}
										onClick={() =>
											run(async () => {
												const next = { code: await window.app.channelsCode(channel.id), links: channel.links.length };
												setCodes((current) => ({ ...current, [channel.id]: next }));
												setTimeout(
													() => setCodes((current) => (current[channel.id] === next ? { ...current, [channel.id]: undefined } : current)),
													LINK_CODE_MS
												);
											})
										}
									>
										{t('settings.channels.newCode')}
									</Button>
								}
							/>
							{channel.links.map((link) => (
								<SettingsRow
									key={link.sender}
									title={link.name}
									description={t('settings.channels.linked', { id: link.sender, date: new Date(link.since).toLocaleDateString() })}
									actionClassName="w-auto justify-end"
									actions={
										<Button variant="outline" size="sm" onClick={() => run(() => window.app.channelsUnlink(channel.id, link.sender))}>
											{t('settings.channels.unlink')}
										</Button>
									}
								/>
							))}
						</SettingsPanel>
					</SettingsSection>
				);
			})}
			{state ? (
				<SettingsSection title={t('settings.channels.tools')} description={t('settings.channels.toolsDescription')}>
					<SettingsPanel>
						{TOOLS.map((group) => {
							const ids = group.items.map((item) => item.id);
							const toggle = (picked: readonly string[], on: boolean): void =>
								run(() =>
									window.app.channelsTools(
										on ? [...new Set([...state.tools, ...picked])] : state.tools.filter((id) => !picked.includes(id))
									)
								);
							return (
								<div key={group.title} className="border-b border-border/60 pb-3 last:border-b-0">
									<SettingsRow
										icon={group.icon}
										title={group.title}
										className="after:hidden"
										actionClassName="w-auto justify-end"
										actions={
											<Switch
												aria-label={group.title}
												checked={ids.every((id) => state.tools.includes(id))}
												onCheckedChange={(on) => toggle(ids, on)}
											/>
										}
									/>
									<div className="grid gap-2 px-4 sm:grid-cols-2">
										{group.items.map((tool) => (
											<Item key={tool.id} className="flex-nowrap rounded-lg border border-border/60">
												<ItemContent className="min-w-0 flex-col items-start gap-0.5">
													<ItemTitle>{tool.label}</ItemTitle>
													<p className="line-clamp-2 text-xs text-muted-foreground">{tool.description}</p>
												</ItemContent>
												<ItemActions className="flex-none">
													<Switch
														aria-label={tool.label}
														checked={state.tools.includes(tool.id)}
														onCheckedChange={(on) => toggle([tool.id], on)}
													/>
												</ItemActions>
											</Item>
										))}
									</div>
								</div>
							);
						})}
					</SettingsPanel>
				</SettingsSection>
			) : null}
		</SettingsPageShell>
	);
}
