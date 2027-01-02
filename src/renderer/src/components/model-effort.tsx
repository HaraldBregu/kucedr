import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { ModelReasoningEffort } from '@shared/agent_types';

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
								className={cn('min-w-0 truncate first-letter:uppercase hover:text-foreground', index === at && 'text-foreground')}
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
				{at > 0 && (
					<div
						aria-hidden="true"
						className="pointer-events-none absolute inset-y-0 left-0 animate-dither bg-[radial-gradient(circle,currentColor_1px,transparent_1.5px)] bg-size-[5px_5px] [mask-composite:intersect] [mask-image:repeating-linear-gradient(120deg,#000_0,rgb(0_0_0/0.3)_15px,#000_30px),linear-gradient(to_right,transparent,#000_70%)] [mask-repeat:no-repeat] [mask-size:200%_100%,100%_100%]"
						style={{ width: `calc(1.5rem + ${at / levels.length} * (100% - 3rem))` }}
					/>
				)}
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
					className="relative block h-9 w-full focus-visible:outline-none disabled:cursor-not-allowed [&::-webkit-slider-runnable-track]:bg-transparent! [&::-webkit-slider-thumb]:-mt-3! [&::-webkit-slider-thumb]:h-7! [&::-webkit-slider-thumb]:w-10! [&::-webkit-slider-thumb]:rounded-full! [&::-webkit-slider-thumb]:bg-[radial-gradient(circle,currentColor_3px,transparent_3.5px)]"
				/>
			</div>
		</div>
	);
}
