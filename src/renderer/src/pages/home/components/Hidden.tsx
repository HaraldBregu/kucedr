import { useEffect, useState, type ReactElement } from 'react';
import { EyeOff } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { HiddenValue } from '@shared/mask';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// Marks a message whose text holds values the model sees only as placeholders. The check uses
// the current settings, so it shows what is hidden from the next send of the chat.
export function Hidden({ text }: { readonly text: string }): ReactElement | null {
	const { t } = useTranslation();
	const [values, setValues] = useState<HiddenValue[]>([]);

	useEffect(() => {
		let active = true;
		void window.app.hidden(text).then(
			(result) => {
				if (active) setValues(result);
			},
			() => undefined
		);
		return () => {
			active = false;
		};
	}, [text]);

	if (!values.length) return null;
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Badge variant="secondary" tabIndex={0}>
						<EyeOff />
						{t('chat.hidden.label')}
					</Badge>
				}
			/>
			<TooltipContent className="max-w-80">
				<div className="flex flex-col gap-1">
					<p>{t('chat.hidden.description')}</p>
					<ul>
						{values.map(({ kind, value }) => (
							<li key={value} className="break-words">
								{kind === 'SECRET'
									? t('chat.hidden.kinds.SECRET')
									: `${t(`chat.hidden.kinds.${kind}`)}: ${value}`}
							</li>
						))}
					</ul>
				</div>
			</TooltipContent>
		</Tooltip>
	);
}
