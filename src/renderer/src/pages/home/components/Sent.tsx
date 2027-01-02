import type { ReactElement } from 'react';
import { Send } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { AgentToolPart } from '../context';
import { toolPartLabel } from './tool-label';

export function Sent({ tools }: { readonly tools: readonly AgentToolPart[] }): ReactElement | null {
	const { t } = useTranslation();
	const sent = tools.filter((tool) => tool.sent?.length);

	if (!sent.length) return null;
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Badge variant="secondary" tabIndex={0}>
						<Send />
						{t('chat.sent.label')}
					</Badge>
				}
			/>
			<TooltipContent className="max-w-80">
				<div className="flex flex-col gap-1">
					<p>{t('chat.sent.description')}</p>
					<ul>
						{sent.map((tool) => (
							<li key={tool.toolCallId} className="break-words">
								{`${toolPartLabel(tool, t)}: ${(tool.sent ?? []).map((kind) => t(`chat.hidden.kinds.${kind}`)).join(', ')}`}
							</li>
						))}
					</ul>
				</div>
			</TooltipContent>
		</Tooltip>
	);
}
