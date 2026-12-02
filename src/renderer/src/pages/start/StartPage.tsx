import React, { useReducer, useState } from 'react';
import { AlertCircle, ArrowRight, LoaderCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboarding } from '@/contexts/useOnboarding';
import { providers } from '@/lib/providers';
import { SetupChatStep } from './components/SetupChatStep';
import { SetupProviderStep } from './components/SetupProviderStep';
import { SetupStepProgress } from './components/SetupStepProgress';
import { SetupPluginsStep } from './components/SetupPluginsStep';
import { SetupRestoreStep } from './components/SetupRestoreStep';
import {
	actionableProviderCatalog,
	getErrorMessage,
	getSelectedServiceModel,
	SETUP_STEPS,
	STEP_COPY,
} from './setupConstants';
import { useSetupModelServices } from './hooks/useSetupModelServices';
import { createInitialSetupState, setupReducer } from './state/setupReducer';
import type { OnboardingStep } from './setupTypes';
import type { StorageOperationStatus } from '@shared/storage_types';
import { AuthStep } from './components/AuthStep';
import { LandingStep } from './components/LandingStep';
import './components/landing.css';

const StartPage: React.FC = () => {
	const { t } = useTranslation();
	const { state: authState, localOnly, requireSignIn, skipSignIn } = useAuth();
	const { phase, start, restart, refreshConfiguration } = useOnboarding();
	const [state, dispatch] = useReducer(setupReducer, undefined, createInitialSetupState);
	const [restoreStatus, setRestoreStatus] = useState<StorageOperationStatus>();
	const { step, serviceStates, loadingModels, savingConfig, errorMessage } = state;
	const { handleServiceChange, handleSaveModels } = useSetupModelServices(state, dispatch);
	const stepIndex = SETUP_STEPS.indexOf(step);
	const canContinueModels =
		getSelectedServiceModel(serviceStates.assistant) !== undefined &&
		!loadingModels &&
		!savingConfig;
	const isBusy = savingConfig || loadingModels;
	const restoring = step === 'restore' && restoreStatus?.state === 'running';
	const currentStep: OnboardingStep =
		phase === 'auth' ? 'auth' : phase === 'setup' ? step : 'landing';

	function handleBack(): void {
		if (stepIndex === 0) {
			if (localOnly) requireSignIn();
			else restart();
			return;
		}

		const previousStep = SETUP_STEPS[stepIndex - 1];
		if (previousStep) dispatch({ type: 'GO_TO_STEP', step: previousStep });
	}

	function handleContinueModelProvider(): void {
		void window.provider
			.list('models')
			.then(async (storedProviders) => {
				const modelProviderIds = new Set(
					actionableProviderCatalog().map((provider) => provider.id)
				);
				const hasSavedKey = storedProviders.some(
					(provider) => modelProviderIds.has(provider.id) && provider.saved
				);
				const keylessModels = hasSavedKey
					? []
					: await Promise.all(
							providers()
								.filter((provider) => provider.authentication === 'none' && provider.modelsUrl)
								.map((provider) =>
									window.provider.listModels(provider.id, true).catch(() => [])
								)
						);
				if (hasSavedKey || keylessModels.some((models) => models.length > 0)) {
					dispatch({ type: 'GO_TO_STEP', step: 'chat' });
				} else {
					dispatch({
						type: 'SET_ERROR',
						message: 'Add a model provider API key or run a local model to continue.',
					});
				}
			})
			.catch((error) => {
				dispatch({
					type: 'SET_ERROR',
					message: getErrorMessage(error, 'Could not check saved provider access.'),
				});
			});
	}

	function finishSetup(): void {
		void handleSaveModels().then(async (saved) => {
			if (!saved) return;
			const complete = await refreshConfiguration();
			if (!complete) {
				dispatch({
					type: 'SET_ERROR',
					message: 'Your assistant configuration could not be verified.',
				});
			}
		});
	}

	function handlePrimaryAction(): void {
		if (step === 'restore') {
			dispatch({ type: 'GO_TO_STEP', step: 'extras' });
			return;
		}
		if (step === 'extras') {
			dispatch({ type: 'GO_TO_STEP', step: 'modelProvider' });
			return;
		}
		if (step === 'modelProvider') {
			handleContinueModelProvider();
			return;
		}
		finishSetup();
	}

	function renderSetupStep(): React.JSX.Element {
		if (step === 'modelProvider') {
			return (
				<SetupProviderStep
					section="models"
					title={t(STEP_COPY.modelProvider.title)}
					description={t(STEP_COPY.modelProvider.description)}
				/>
			);
		}

		if (step === 'extras') return <SetupPluginsStep />;
		if (step === 'restore') return <SetupRestoreStep onStatusChange={setRestoreStatus} />;

		const AssistantStep = SetupChatStep;
		return (
			<AssistantStep
				serviceStates={serviceStates}
				loadingModels={loadingModels}
				savingConfig={savingConfig}
				onServiceChange={handleServiceChange}
			/>
		);
	}

	const content =
		phase === 'auth' ? <AuthStep /> : phase === 'setup' ? renderSetupStep() : <LandingStep />;
	const loading = authState.status === 'loading';

	return (
		<main className="landing grid h-full min-h-0 grid-cols-[360px_minmax(0,1fr)] bg-background p-2 text-foreground">
			<aside
				className="landing-art flex flex-col items-center rounded-xl px-6 pt-3 pb-4 text-center text-white"
				style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
			>
				<div className="my-auto flex flex-col items-center">
					<span className="landing-logo size-24 shrink-0 bg-white" role="img" aria-label="Kucedr logo" />
					<p className="mt-6 font-heading text-3xl font-black tracking-tight">Kucedr</p>
					<p className="mt-2 text-balance text-base text-white/80">The AI agent you own.</p>
				</div>
				<p className="text-xs text-white/70">Version {__APP_VERSION__}</p>
			</aside>
			<section className="flex min-h-0 flex-col">
				<header
					className="flex h-12 shrink-0 items-center justify-center"
					style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
				>
					<SetupStepProgress currentStep={currentStep} />
				</header>
				<div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
					{content}
				</div>
				{phase === 'setup' && errorMessage ? (
					<div
						className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-destructive sm:mx-6"
						role="alert"
					>
						<AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
						<p className="min-w-0 break-words text-xs font-medium leading-4">{errorMessage}</p>
					</div>
				) : null}
				<footer className="flex min-h-16 shrink-0 flex-wrap items-center justify-center gap-2 px-4 py-3">
					{phase === 'landing' ? (
						<Button className="min-w-40" size="lg" disabled={loading} aria-busy={loading} onClick={start}>
							{loading ? <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" /> : null}
							{loading ? 'Checking your session…' : 'Get started'}
						</Button>
					) : null}
					{phase === 'auth' && authState.status !== 'recovery' ? (
						<Button type="button" variant="ghost" size="sm" onClick={skipSignIn}>
							Skip
						</Button>
					) : null}
					{phase === 'setup' ? (
						<>
							<Button type="button" variant="outline" size="sm" disabled={isBusy || restoring} onClick={handleBack}>
								{t('start.back')}
							</Button>
							<Button
								type="button"
								size="sm"
								disabled={isBusy || restoring || (step === 'chat' && !canContinueModels)}
								onClick={handlePrimaryAction}
							>
								{isBusy
									? t('start.saving')
									: step === 'chat'
										? t('start.finish')
										: step === 'restore' && !restoreStatus
											? t('start.skip')
											: t('start.continue')}
								{isBusy ? (
									<LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
								) : (
									<ArrowRight className="size-3.5" aria-hidden="true" />
								)}
							</Button>
						</>
					) : null}
				</footer>
			</section>
		</main>
	);
};

export default StartPage;
