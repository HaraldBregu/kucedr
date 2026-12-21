import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { ONBOARDING_STEPS, ONBOARDING_STEP_TITLES } from '../setupConstants';
import type { OnboardingStep } from '../setupTypes';

type SetupStepProgressProps = {
	readonly currentStep: Exclude<OnboardingStep, 'landing'>;
};

export function SetupStepProgress({ currentStep }: SetupStepProgressProps): React.JSX.Element {
	const { t } = useTranslation();
	const currentIndex = ONBOARDING_STEPS.indexOf(currentStep);
	const currentStepName = ONBOARDING_STEP_TITLES[currentStep];

	return (
		<div>
			<div className="flex items-center justify-center gap-1.5" aria-hidden="true">
				{ONBOARDING_STEPS.map((onboardingStep, index) => (
					<span
						key={onboardingStep}
						className={cn(
							'h-1.5 rounded-full transition-all duration-300',
							index === currentIndex
								? 'w-6 bg-primary'
								: index < currentIndex
									? 'w-1.5 bg-primary/50'
									: 'w-1.5 bg-muted'
						)}
					/>
				))}
			</div>
			<p
				className="sr-only"
				role="status"
				aria-live="polite"
			>
				<span className="font-medium text-foreground">{t(currentStepName)}</span>
				{` · ${t('start.stepCount', { current: currentIndex + 1, total: ONBOARDING_STEPS.length })}`}
			</p>
		</div>
	);
}
