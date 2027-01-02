import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { LINK_CODE_MS, type ChannelInfo, type ChannelsState } from '@shared/channel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BotRow } from '@/pages/home/bots/Row';

export function ChannelRows({
	channel,
	run,
}: {
	readonly channel: ChannelInfo;
	readonly run: (action: () => Promise<ChannelsState | void>) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [drafts, setDrafts] = useState<Record<string, string>>({});
	const [editing, setEditing] = useState<string[]>([]);
	const [shown, setShown] = useState<{ code: string; links: number }>();
	const account = channel.account ?? channel.title;
	const code = shown && channel.links.length <= shown.links ? shown.code : undefined;
	const status =
		channel.state === 'ready'
			? t('settings.channels.ready', { account })
			: channel.state === 'off'
				? t('settings.channels.off')
				: (channel.error ?? t('settings.channels.starting'));

	return (
		<>
			<BotRow title={t('settings.channels.status')} hint={`${status} ${t('settings.channels.hosts', { hosts: channel.hosts.join(', ') })}`} />
			{channel.settings.map((setting) => {
				const open = !setting.set || editing.includes(setting.key);
				return (
					<BotRow key={setting.key} title={setting.title} hint={setting.description}>
						{open ? (
							<form
								className="flex items-center gap-1.5"
								onSubmit={(event) => {
									event.preventDefault();
									const value = drafts[setting.key]?.trim();
									if (!value) return;
									run(async () => {
										await window.plugins.saveSettings(channel.id, setting.key, value);
										setDrafts((current) => ({ ...current, [setting.key]: '' }));
										setEditing((current) => current.filter((item) => item !== setting.key));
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
									value={drafts[setting.key] ?? ''}
									onChange={(event) => setDrafts((current) => ({ ...current, [setting.key]: event.target.value }))}
								/>
								<Button type="submit" size="sm" disabled={!drafts[setting.key]?.trim()}>
									{t('settings.channels.save')}
								</Button>
							</form>
						) : (
							<Button variant="outline" size="sm" onClick={() => setEditing((current) => [...current, setting.key])}>
								{t('settings.channels.change')}
							</Button>
						)}
					</BotRow>
				);
			})}
			{channel.invite ? (
				<BotRow title={t('settings.channels.invite')} hint={t('settings.channels.inviteHint')}>
					<Button variant="outline" size="sm" onClick={() => void window.app.openExternalUrl(channel.invite!)}>
						{t('settings.channels.open')}
					</Button>
				</BotRow>
			) : null}
			{channel.setup ? (
				<BotRow title={t('settings.channels.setup')} hint={channel.setup}>
					<Button variant="outline" size="sm" onClick={() => void window.app.openExternalUrl(channel.setup!)}>
						{t('settings.channels.open')}
					</Button>
				</BotRow>
			) : null}
			<BotRow
				title={t('settings.channels.link')}
				hint={
					channel.state !== 'ready'
						? t('settings.channels.linkOff')
						: code
							? t('settings.channels.code', { code, account })
							: channel.links.length
								? channel.id === channel.plugin
									? t('settings.channels.linkMore', { account })
									: channel.bot
										? t('settings.channels.linkMoreBot', { account, bot: channel.bot.name })
										: t('settings.channels.botMissing')
								: t('settings.channels.linkDescription', { account })
				}
			>
				<Button
					variant="outline"
					size="sm"
					disabled={channel.state !== 'ready'}
					onClick={() =>
						run(async () => {
							const next = { code: await window.app.channelsCode(channel.id), links: channel.links.length };
							setShown(next);
							setTimeout(() => setShown((current) => (current === next ? undefined : current)), LINK_CODE_MS);
						})
					}
				>
					{t('settings.channels.newCode')}
				</Button>
			</BotRow>
			{channel.links.map((link) => (
				<BotRow key={link.sender} title={link.name} hint={t('settings.channels.linked', { id: link.sender, date: new Date(link.since).toLocaleDateString() })}>
					<Button variant="outline" size="sm" onClick={() => run(() => window.app.channelsUnlink(channel.id, link.sender))}>
						{t('settings.channels.unlink')}
					</Button>
				</BotRow>
			))}
			{channel.id !== channel.plugin ? (
				<BotRow title={t('settings.channels.remove')} hint={t('settings.channels.removeDescription')}>
					<Button variant="outline" size="sm" onClick={() => run(() => window.app.channelsRemove(channel.id))}>
						{t('settings.channels.removeButton')}
					</Button>
				</BotRow>
			) : null}
		</>
	);
}
