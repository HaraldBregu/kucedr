import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { ModelReasoningEffort } from '@shared/agent_types';

// The colour of each effort, from the lightest to the heaviest.
const TONES: Record<ModelReasoningEffort, string> = {
	none: 'text-muted-foreground',
	instant: 'text-sky-500',
	minimal: 'text-teal-500',
	low: 'text-emerald-500',
	medium: 'text-amber-500',
	high: 'text-orange-500',
	xhigh: 'text-red-500',
	max: 'text-violet-500',
};

// The efforts of a model as a slider under their names; the first place is the model's own choice.
export function ModelEffort({
	levels,
	effort,
	onChange,
}: {
	readonly levels: readonly ModelReasoningEffort[];
	readonly effort?: ModelReasoningEffort;
	readonly onChange: (effort?: ModelReasoningEffort) => void;
}): ReactElement {
	const { t } = useTranslation();
	const at = effort ? Math.max(0, levels.indexOf(effort) + 1) : 0;
	const name = (level?: ModelReasoningEffort): string =>
		level
			? t(`settings.modelServices.effortOptions.${level}`, level)
			: t('settings.modelServices.effortAutomatic', 'Automatic');
	return (
		<div className="shrink-0 border-t px-3 pt-2.5 pb-3">
			<div className="px-1 text-sm font-medium">{t('settings.coding.effort', 'Effort')}</div>
			<div className="flex h-7 items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
				{levels.length === 0
					? t('settings.modelServices.effortUnavailable', 'Effort unavailable for this model')
					: [undefined, ...levels].map((level, index) => (
							<button
								key={level ?? ''}
								type="button"
								tabIndex={-1}
								onClick={() => onChange(level)}
								className={cn('min-w-0 truncate capitalize hover:text-foreground', index === at && 'text-foreground')}
							>
								{name(level)}
							</button>
						))}
			</div>
			<div
				className={cn(
					'relative h-9 overflow-hidden rounded-full bg-muted px-1',
					(at && effort && TONES[effort]) || 'text-muted-foreground',
					levels.length === 0 && 'opacity-40'
				)}
			>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-y-0 left-0 bg-[radial-gradient(circle,currentColor_1px,transparent_1.5px)] bg-size-[5px_5px] [mask-image:linear-gradient(to_right,transparent,black_70%)]"
					style={{ width: `calc(1.5rem + ${at / Math.max(1, levels.length)} * (100% - 3rem))` }}
				/>
				<input
					type="range"
					aria-label={t('settings.modelServices.effort', 'Reasoning effort')}
					aria-valuetext={name(levels[at - 1])}
					min={0}
					max={Math.max(1, levels.length)}
					step={1}
					disabled={levels.length === 0}
					value={at}
					onChange={(event) => onChange(levels[Number(event.target.value) - 1])}
					className="relative block h-9 w-full cursor-pointer appearance-none bg-transparent focus-visible:outline-none disabled:cursor-not-allowed [&::-webkit-slider-thumb]:h-7 [&::-webkit-slider-thumb]:w-10 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[radial-gradient(circle,currentColor_3px,var(--foreground)_3.5px)] [&::-webkit-slider-thumb]:shadow-sm focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-ring"
				/>
			</div>
		</div>
	);
}
