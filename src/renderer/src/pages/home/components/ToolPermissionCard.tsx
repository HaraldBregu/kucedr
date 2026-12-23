import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
	Card,
	CardAction,
	CardContent,
	CardFooter,
	CardHeader,
	CardTitle,
} from '@/components/ui/card';
import type { AgentToolPermissionDecision } from '@/lib/compat';
import { mainCall } from '@shared/main_call';
import type { PendingToolPermission } from '../context';

const TOOL_ACTIONS: Record<string, string> = {
	read: 'read files',
	write: 'write files',
	edit: 'edit files',
	patch: 'apply this patch',
	bash: 'run this command',
};

export function ToolPermissionCard({
	permission,
}: {
	readonly permission: PendingToolPermission;
}): ReactElement {
	const { t } = useTranslation();
	const [responding, setResponding] = useState(false);
	const [error, setError] = useState<string>();
	const [expanded, setExpanded] = useState(false);
	// A bot's one-function tool asks as the main tool call it stands for.
	const main = mainCall(permission.toolName, permission.input);
	const input = main.input;
	const processPayload = main.name === 'process' && [input.action, input.bytes ?? input.literal ?? input.text]
		.filter((value): value is string => typeof value === 'string' && value.length > 0)
		.join(': ');
	const environment = main.name === 'bash' ? Object.entries(input.env ?? {}).map(([key, value]) => `${key}=${JSON.stringify(value)}`) : [];
	const detail = typeof input.command === 'string' && !/^(?:bot$|mcp__|mdl__)/.test(main.name)
		? [...environment, input.command].join('\n')
		: typeof input.path === 'string' && (['read', 'write', 'edit'].includes(main.name) || Object.keys(input).length === 1)
			? input.path
			: processPayload || JSON.stringify(input, null, 2);
	const lines = detail.split('\n').length;
	const collapsed = !expanded && (lines > 5 || detail.length > 400);
	const action = t(`toolPermission.actions.${main.name}`, {
		defaultValue: TOOL_ACTIONS[main.name] ?? t('toolPermission.useTool', { name: main.name }),
	});
	const sensitiveOperation = permission.reason === 'sensitive_operation';
	const wholeChat = main.name === 'use_computer' && input.action !== 'list_apps' && !permission.timed;
	const hostExecution = permission.reason === 'host_execution';
	const destructiveOperation = permission.reason === 'destructive_operation';
	const networkAccess = permission.reason === 'network_access';
	const credentialFile = permission.reason === 'credential_file';
	const pluginChange = permission.reason === 'plugin_capabilities';
	const reasonKey = pluginChange
		? 'toolPermission.pluginReason'
		: credentialFile
		? 'toolPermission.credentialReason'
		: hostExecution
		? 'toolPermission.hostReason'
		: destructiveOperation
			? 'toolPermission.destructiveReason'
			: networkAccess
				? 'toolPermission.networkReason'
				: 'toolPermission.outsideReason';
	const badgeKey = pluginChange
		? 'toolPermission.pluginChange'
		: credentialFile
		? 'toolPermission.credentialFile'
		: hostExecution
		? 'toolPermission.hostAccess'
		: destructiveOperation
			? 'toolPermission.destructiveOperation'
			: networkAccess
				? 'toolPermission.networkAccess'
				: 'toolPermission.outsideLocations';

	const respond = (decision: AgentToolPermissionDecision): void => {
		if (responding) return;
		setResponding(true);
		setError(undefined);
		void window.agent
			.respondToolPermission(
				{
					approvalId: permission.approvalId,
					runId: permission.runId,
					toolName: permission.toolName,
					inputFingerprint: permission.inputFingerprint,
				},
				decision
			)
			.then((accepted) => {
				if (!accepted) throw new Error(t('toolPermission.expired'));
			})
			.catch((cause: unknown) => {
				setResponding(false);
				setError(cause instanceof Error ? cause.message : t('toolPermission.responseFailed'));
			});
	};

	return (
		<Card size="sm" className="mb-2 w-full max-w-2xl" role="alert" aria-live="assertive">
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<ShieldAlert className="size-4 shrink-0 text-muted-foreground" />
					{t('toolPermission.title', { action })}
				</CardTitle>
				<CardAction>
					<Badge variant={hostExecution || destructiveOperation ? 'destructive' : 'secondary'}>
						{sensitiveOperation ? t('toolPermission.sensitiveAccess', { defaultValue: 'Sensitive action' }) : t(badgeKey)}
					</Badge>
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-2">
				{permission.targets.length > 0 && (
					<div>
						<p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t(networkAccess ? 'toolPermission.sites' : pluginChange ? 'toolPermission.pluginCapabilities' : 'toolPermission.location')}</p>
						<div className="space-y-1">
							{permission.targets.map((target) => (
								<p key={target} className="break-all rounded-md bg-muted px-2 py-1.5 font-mono text-xs">{target}</p>
							))}
						</div>
					</div>
				)}
				<p className="text-xs text-muted-foreground">
					{wholeChat ? t('toolPermission.computerReason') : sensitiveOperation ? t('toolPermission.sensitiveReason', { defaultValue: 'Approve this specific action before the assistant accesses a service, records media, spends money, or saves lasting changes.' }) : t(reasonKey)}
				</p>
				{detail && <pre className={`${collapsed ? 'max-h-24 overflow-hidden' : 'overflow-auto'} whitespace-pre-wrap break-all rounded-md bg-muted px-2 py-1.5 font-mono text-xs text-muted-foreground`}><code>{detail}</code></pre>}
				{collapsed && <Button type="button" variant="link" size="xs" className="h-auto p-0" onClick={() => setExpanded(true)}>{t('toolPermission.showAll', { count: lines })}</Button>}
				{error && <p className="text-xs text-destructive" aria-live="polite">{error}</p>}
			</CardContent>
			<CardFooter className="flex flex-wrap justify-end gap-2">
				<Button type="button" variant="ghost" size="sm" disabled={responding} onClick={() => respond('reject')}>{t('toolPermission.deny')}</Button>
				{permission.timed && (
					<Button type="button" variant="outline" size="sm" disabled={responding || collapsed} onClick={() => respond('approve_hour')}>{t('toolPermission.allowHour')}</Button>
				)}
				{permission.persistable && (
					<Button type="button" variant="outline" size="sm" disabled={responding || collapsed} onClick={() => respond('approve_always')}>{t(permission.targets.length > 0 && !networkAccess ? 'toolPermission.trustLocation' : 'toolPermission.allowAlways')}</Button>
				)}
				{permission.allowOnce && (
					<Button type="button" size="sm" disabled={responding || collapsed} onClick={() => respond('approve')}>{t(wholeChat ? 'toolPermission.allowChat' : 'toolPermission.allowOnce')}</Button>
				)}
			</CardFooter>
		</Card>
	);
}
