import { useEffect, useState, type ReactElement } from 'react';
import { Check, Copy } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { hookUrl } from '@shared/hook';
import { BotRow } from '../Row';

// A background task that starts on a web request: its address on this computer and its secret, once the task is saved.
// Nothing here changes the task, so it stays usable while the bot's settings are not being edited.
export function WebhookTrigger({ botId, taskId, sealed, main }: { readonly botId?: string; readonly taskId?: string; readonly sealed?: string; readonly main?: boolean }): ReactElement {
	const { t } = useTranslation();
	const [hook, setHook] = useState<{ port: number; token: string }>();
	const [copied, setCopied] = useState('');

	useEffect(() => {
		setHook(undefined);
		if (!taskId || (!botId && !main)) return;
		let current = true;
		void (botId ? window.bots.hook(botId, taskId) : window.tasks.webhookRead(taskId))
			.then((found) => current && setHook(found))
			.catch(() => undefined);
		return () => {
			current = false;
		};
	}, [botId, taskId, sealed, main]);

	const explain = main
		? t('bots.assistant.webhookHint', 'A request to this address starts the task, and the assistant gets what it sends. It works from this computer while the app is open, at most every 5 minutes.')
		: t('bots.triggerWebhookHint', 'A request to this address starts the task, and the bot gets what it sends. It works from this computer while the app is open, at most every 5 minutes.');
	if (!hook)
		return (
			<BotRow
				title={t('bots.webhook.address', 'Address')}
				hint={`${explain} ${main ? t('bots.assistant.webhookSave', 'Save the task to get the address and its secret.') : t('bots.triggerWebhookSave', 'Save the bot to get the address and its secret.')}`}
			/>
		);

	const address = hookUrl(hook.port, taskId!);
	const copy = (name: string, text: string): void =>
		void navigator.clipboard
			.writeText(text)
			.then(() => {
				setCopied(name);
				setTimeout(() => setCopied(''), 2000);
			})
			.catch(() => undefined);
	const button = (name: string, label: string, text: string): ReactElement => (
		<Button type="button" variant="outline" size="icon" aria-label={label} title={label} onClick={() => copy(name, text)}>
			{copied === name ? <Check /> : <Copy />}
		</Button>
	);
	return (
		<>
			<BotRow title={t('bots.webhook.address', 'Address')} hint={`${explain} ${t('bots.webhook.addressHint', 'The address stays the same when the app restarts, unless another program has taken its port.')}`} below>
				<div className="flex w-full gap-2">
					<Input readOnly value={address} aria-label={t('bots.webhook.address', 'Address')} className="min-w-0 flex-1 font-mono focus-visible:outline-none!" />
					{button('address', t('bots.webhook.copyAddress', 'Copy address'), address)}
				</div>
			</BotRow>
			<BotRow title={t('bots.webhook.secret', 'Secret')} hint={t('bots.webhook.secretHint', 'Sent with each request as a bearer token.')} below>
				<div className="flex w-full gap-2">
					<Input readOnly type="password" value={hook.token} aria-label={t('bots.webhook.secret', 'Secret')} className="min-w-0 flex-1 font-mono focus-visible:outline-none!" />
					{button('secret', t('bots.webhook.copySecret', 'Copy secret'), hook.token)}
				</div>
			</BotRow>
			<BotRow title={t('bots.webhook.command', 'Ready command')} hint={t('bots.webhook.commandHint', 'A curl line with the address and the secret, to try it from a terminal.')}>
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={() => copy('command', `curl -X POST ${address} -H "Authorization: Bearer ${hook.token}" -H "Content-Type: text/plain" -d "What happened"`)}
				>
					{copied === 'command' ? <Check /> : <Copy />}
					{copied === 'command' ? t('bots.webhookCopied', 'Copied') : t('bots.webhookCopy', 'Copy command')}
				</Button>
			</BotRow>
		</>
	);
}
