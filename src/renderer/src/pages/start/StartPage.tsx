import React, { useReducer, useState } from 'react';
import { AlertCircle, ArrowRight, LoaderCircle } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { WindowControls } from '@/components/app/navigationbar/components/WindowControls';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboarding } from '@/contexts/useOnboarding';
import { IS_MAC } from '@/lib/platform';
import { loadModels, providerIdsFor, providers } from '@/lib/providers';
import { SetupChatStep } from './components/SetupChatStep';
import { SetupProviderStep } from './components/SetupProviderStep';
import { SetupStepProgress } from './components/SetupStepProgress';
import { SetupPluginsStep } from './components/SetupPluginsStep';
import { SetupPermissionsStep } from './components/SetupPermissionsStep';
import {
	getErrorMessage,
	getSelectedServiceModel,
	SETUP_STEPS,
	STEP_COPY,
} from './setupConstants';
import { useSetupModelServices } from './hooks/useSetupModelServices';
import { createInitialSetupState, setupReducer } from './state/setupReducer';
import type { OnboardingStep } from './setupTypes';
import { AuthStep } from './components/AuthStep';
import { LandingStep } from './components/LandingStep';
import './components/landing.css';

const StartPage: React.FC = () => {
	const { t } = useTranslation();
	const { state: authState, localOnly, requireSignIn, skipSignIn } = useAuth();
	const { phase, start, restart, refreshConfiguration } = useOnboarding();
	const [state, dispatch] = useReducer(setupReducer, undefined, createInitialSetupState);
	const { step, serviceStates, loadingModels, savingConfig, errorMessage } = state;
	const { handleServiceChange, handleSaveModels } = useSetupModelServices(state, dispatch);
	const [pluginsReady, setPluginsReady] = useState(false);
	const stepIndex = SETUP_STEPS.indexOf(step);
	const canContinueModels =
		getSelectedServiceModel(serviceStates.assistant) !== undefined &&
		!loadingModels &&
		!savingConfig;
	const isBusy = savingConfig || loadingModels;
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
		dispatch({ type: 'SET_LOADING_MODELS', loading: true });
		void loadModels()
			.then(() => window.provider.list('models'))
			.then(async (storedProviders) => {
				const llmProviderIds = new Set(providerIdsFor('llm'));
				const hasSavedKey = storedProviders.some(
					(provider) => llmProviderIds.has(provider.id) && provider.saved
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
				if (
					hasSavedKey ||
					keylessModels.some((models) => models.some((model) => (model.type ?? 'llm') === 'llm'))
				) {
					dispatch({ type: 'GO_TO_STEP', step: 'chat' });
				} else {
					dispatch({ type: 'SET_LOADING_MODELS', loading: false });
					dispatch({
						type: 'SET_ERROR',
						message: t('start.errors.needModel'),
					});
				}
			})
			.catch((error) => {
				dispatch({ type: 'SET_LOADING_MODELS', loading: false });
				dispatch({
					type: 'SET_ERROR',
					message: getErrorMessage(error, t('start.errors.checkAccess')),
				});
			});
	}

	function finishSetup(): void {
		void refreshConfiguration().then((complete) => {
			if (!complete) {
				dispatch({
					type: 'SET_ERROR',
					message: t('start.errors.notVerified'),
				});
			}
		});
	}

	function handlePrimaryAction(): void {
		if (step === 'extras') {
			dispatch({ type: 'GO_TO_STEP', step: 'modelProvider' });
			return;
		}
		if (step === 'modelProvider') {
			handleContinueModelProvider();
			return;
		}
		if (step === 'chat') {
			void handleSaveModels().then((saved) => {
				if (saved) dispatch({ type: 'GO_TO_STEP', step: 'permissions' });
			});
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

		if (step === 'extras') return <SetupPluginsStep onReady={setPluginsReady} />;

		if (step === 'permissions') return <SetupPermissionsStep />;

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
		<main className="landing grid h-full min-h-0 grid-cols-[360px_minmax(0,1fr)] bg-background text-foreground">
			<aside
				className="landing-art flex flex-col items-center px-6 pt-3 pb-4 text-center text-white"
				style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
			>
				<div className="my-auto flex flex-col items-center">
					<span className="landing-logo size-24 shrink-0 bg-white" role="img" aria-label={t('start.brand.logo')} />
					<p className="mt-6 font-heading text-3xl font-black tracking-tight">Kucedr</p>
					<p className="mt-2 text-balance text-base text-white/80">{t('start.brand.tagline')}</p>
				</div>
				<p className="text-xs text-white/70">{t('start.brand.version', { version: __APP_VERSION__ })}</p>
			</aside>
			<section className="flex min-h-0 flex-col">
				<header
					className="relative flex h-12 shrink-0 items-center justify-center"
					style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
				>
					{currentStep === 'landing' ? null : <SetupStepProgress currentStep={currentStep} />}
					{IS_MAC ? null : (
						<div
							className="absolute inset-y-0 right-0"
							style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
						>
							<WindowControls />
						</div>
					)}
				</header>
				<div
					className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 sm:px-6"
					onFocusCapture={() => {
						if (errorMessage) dispatch({ type: 'CLEAR_ERROR' });
					}}
				>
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
						<Button
							className="min-w-40"
							size="lg"
							autoFocus
							disabled={loading}
							aria-busy={loading}
							onClick={start}
						>
							{loading ? <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" /> : null}
							{loading ? t('start.checkingSession') : t('start.getStarted')}
						</Button>
					) : null}
					{phase === 'auth' && authState.status !== 'recovery' ? (
						<Button type="button" variant="ghost" size="sm" onClick={skipSignIn}>
							{t('start.skip')}
						</Button>
					) : null}
					{phase === 'setup' ? (
						<>
							<Button type="button" variant="outline" size="sm" disabled={isBusy} onClick={handleBack}>
								{t('start.back')}
							</Button>
							<Button
								type="button"
								size="sm"
								disabled={
									isBusy ||
									(step === 'extras' && !pluginsReady) ||
									(step === 'chat' && !canContinueModels)
								}
								onClick={handlePrimaryAction}
							>
								{savingConfig
									? t('start.saving')
									: step === 'permissions'
										? t('start.finish')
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
