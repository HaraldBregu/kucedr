import type { ReactElement } from 'react';
import { KeyRound } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { AgentToolPart } from '../context';
import { toolPartLabel } from './tool-label';

export function Granted({ tools }: { readonly tools: readonly AgentToolPart[] }): ReactElement | null {
	const { t } = useTranslation();
	const granted = tools.filter((tool) => tool.grant);

	if (!granted.length) return null;
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Badge variant="secondary" tabIndex={0}>
						<KeyRound />
						{t(granted.some((tool) => tool.grant === 'timed') ? 'chat.granted.timed' : 'chat.granted.standing')}
					</Badge>
				}
			/>
			<TooltipContent className="max-w-80">
				<div className="flex flex-col gap-1">
					<p>{t('chat.granted.description')}</p>
					<ul>
						{granted.map((tool) => (
							<li key={tool.toolCallId} className="break-words">
								{toolPartLabel(tool, t)}
							</li>
						))}
					</ul>
				</div>
			</TooltipContent>
		</Tooltip>
	);
}
