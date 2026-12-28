import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import { useSpaces } from '@/spaces/context';
import type { HomeChatMessage } from '../context';

// What the chat is: the workspace it lives in, when it was written in, how long it is and what answered in it.
export function ChatFacts({ messages }: { readonly messages: readonly HomeChatMessage[] }): ReactElement {
	const { t, i18n } = useTranslation();
	const { current, workspaces } = useSpaces();
	const locale = i18n.language;
	const workspace = workspaces.find((item) => item.id === current);
	const times: number[] = [];
	const models = new Set<string>();
	let count = 0;
	let input = 0;
	let output = 0;
	for (const message of messages) {
		if (message.role === 'summary') continue;
		count++;
		const at = message.role === 'user' ? message.createdAtMs : (message.completedAtMs ?? message.startedAtMs);
		if (at) times.push(at);
		if (message.role !== 'agent') continue;
		if (message.model) models.add(message.model);
		input += message.inputTokens ?? 0;
		output += message.outputTokens ?? 0;
	}
	const date = (ms: number): string => new Date(ms).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
	const facts = ([
		[t('bots.workspace', 'Workspace'), current === DEFAULT_WORKSPACE ? t('spaces.personal', 'Personal') : workspace?.name],
		[t('chat.panel.started', 'Started'), times.length ? date(Math.min(...times)) : undefined],
		[t('chat.panel.updated', 'Last message'), times.length > 1 ? date(Math.max(...times)) : undefined],
		[t('chat.panel.messages', 'Messages'), count ? count.toLocaleString(locale) : undefined],
		[t('chat.panel.models', { count: models.size, defaultValue: 'Model' }), models.size ? [...models].join(', ') : undefined],
		[t('chat.insights.input', 'Input tokens'), input ? input.toLocaleString(locale) : undefined],
		[t('chat.insights.output', 'Output tokens'), output ? output.toLocaleString(locale) : undefined],
	] as const).filter((fact): fact is readonly [string, string] => fact[1] !== undefined);
	return (
		<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 px-3 pb-1 text-sm">
			{facts.map(([label, value]) => (
				<div className="contents" key={label}>
					<dt className="text-muted-foreground">{label}</dt>
					<dd className="text-right tabular-nums [overflow-wrap:anywhere]">{value}</dd>
				</div>
			))}
		</dl>
	);
}
