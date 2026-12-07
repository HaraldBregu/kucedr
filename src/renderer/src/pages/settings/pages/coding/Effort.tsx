import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CODING_THINKING_LEVELS, type CodingThinkingLevel } from '@shared/coding_types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

// Default reasoning effort for a coding agent's new sessions.
export function CodingEffort({ harness }: { readonly harness: string }): React.JSX.Element {
	const { t } = useTranslation();
	const [effort, setEffort] = useState<CodingThinkingLevel | null>(null);
	useEffect(() => {
		void window.coder.getSettings(harness).then((settings) => setEffort(settings.thinkingLevel));
	}, [harness]);
	return (
		<Select
			value={effort}
			disabled={effort === null}
			onValueChange={(value) => {
				const level = CODING_THINKING_LEVELS.find((item) => item === value);
				if (!level) return;
				const previous = effort;
				setEffort(level);
				void window.coder
					.getSettings(harness)
					.then((settings) => window.coder.saveSettings({ ...settings, thinkingLevel: level }))
					.catch(() => setEffort(previous));
			}}
		>
			<SelectTrigger size="sm" className="w-56 max-w-full text-xs" aria-label={t('settings.coding.effort')}>
				<SelectValue>{effort ? t(`settings.coding.effortLevels.${effort}`) : null}</SelectValue>
			</SelectTrigger>
			<SelectContent>
				{CODING_THINKING_LEVELS.map((level) => (
					<SelectItem key={level} value={level}>
						{t(`settings.coding.effortLevels.${level}`)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
