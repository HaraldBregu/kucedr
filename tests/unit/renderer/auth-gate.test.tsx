import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { AuthApi, AuthState } from '../../../src/shared/auth_types';
import '../../../src/renderer/src/i18n';
import { StartupGate } from '../../../src/renderer/src/auth/Gate';
import { AuthProvider } from '../../../src/renderer/src/contexts/AuthContext';
import { OnboardingProvider } from '../../../src/renderer/src/contexts/OnboardingProvider';
import { useOnboarding } from '../../../src/renderer/src/contexts/useOnboarding';
import * as providers from '../../../src/renderer/src/lib/providers';
import * as setupState from '../../../src/renderer/src/pages/start/state/setupReducer';
import * as setupServices from '../../../src/renderer/src/pages/start/hooks/useSetupModelServices';
import StartPage from '../../../src/renderer/src/pages/start/StartPage';

jest.mock('../../../src/renderer/src/components/app/base/logo-view', () => ({
	LogoView: () => <span aria-label="Kucedr" />,
}));

jest.mock('../../../src/renderer/src/pages/start/components/SetupProviderStep', () => ({
	SetupProviderStep: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

jest.mock('../../../src/renderer/src/pages/start/components/SetupPluginsStep', () => ({
	SetupPluginsStep: ({ onReady }: { onReady: (ready: boolean) => void }) => (
		<>
			<h1>Plugins</h1>
			<button type="button" onClick={() => onReady(true)}>
				Install chat provider
			</button>
		</>
	),
}));

jest.mock('../../../src/renderer/src/pages/start/components/SetupChatStep', () => ({
	SetupChatStep: () => <h1>Chat assistant</h1>,
}));

jest.mock('../../../src/renderer/src/pages/start/components/SetupPermissionsStep', () => ({
	SetupPermissionsStep: () => <h1>Choose permissions</h1>,
}));

function Location(): React.JSX.Element {
	const location = useLocation();
	return <output aria-label="Current route">{location.pathname}</output>;
}

function RefreshConfiguration(): React.JSX.Element {
	const { refreshConfiguration } = useOnboarding();
	return (
		<button type="button" onClick={() => void refreshConfiguration()}>
			Refresh configuration
		</button>
	);
}

function authApi(initialState: AuthState, signedInState?: AuthState): AuthApi {
	let listener: ((next: AuthState) => void) | undefined;
	return {
		getState: jest.fn(async () => initialState),
		signIn: jest.fn(async () => {
			const next = signedInState ?? initialState;
			listener?.(next);
			return next;
		}),
		signInWithGoogle: jest.fn(),
		signUp: jest.fn(),
		resendConfirmation: jest.fn(),
		requestPasswordReset: jest.fn(),
		updatePassword: jest.fn(),
		signOut: jest.fn(async () => {
			const next: AuthState = { status: 'signedOut', persistence: initialState.persistence };
			listener?.(next);
			return next;
		}),
		usage: jest.fn(async () => null),
		onStateChanged: jest.fn((callback) => {
			listener = callback;
			return jest.fn();
		}),
	};
}

function renderFlow(path: string): ReturnType<typeof render> {
	return render(
		<AuthProvider>
			<OnboardingProvider>
				<MemoryRouter initialEntries={[path]}>
					<StartupGate>
						<Routes>
							<Route
								path="/start"
								element={
									<>
										<Location />
										<StartPage />
										<RefreshConfiguration />
									</>
								}
							/>
							<Route
								path="/home"
								element={
									<>
										<Location />
										<Link to="/settings/account">Account settings</Link>
									</>
								}
							/>
							<Route
								path="/settings/account"
								element={
									<>
										<Location />
										<button type="button" onClick={() => void window.auth.signOut()}>
											Sign out
										</button>
									</>
								}
							/>
							<Route path="*" element={<Location />} />
						</Routes>
					</StartupGate>
				</MemoryRouter>
			</OnboardingProvider>
		</AuthProvider>
	);
}

beforeEach(() => {
	Object.defineProperty(globalThis, '__APP_VERSION__', { configurable: true, value: '1.1.0' });
	localStorage.clear();
	sessionStorage.clear();
	window.models = { text: { getProviderId: jest.fn(async () => undefined) } } as never;
	window.agent = {
		getModelId: jest.fn(async () => ''),
	} as never;
	window.win = { openStart: jest.fn(), openMain: jest.fn(), isFullScreen: async () => false, isMaximized: async () => false, onFullScreenChange: () => () => undefined, onMaximizeChange: () => () => undefined } as never;
});

it.each(['/auth', '/setup', '/config', '/home'])(
	'funnels %s through the start window',
	async (path) => {
		window.auth = authApi({ status: 'signedOut', persistence: 'encrypted' });
		renderFlow(path);

		await waitFor(() => expect(window.win.openStart).toHaveBeenCalled());
		expect(screen.queryByLabelText('Current route')).not.toBeInTheDocument();
	}
);

it.each(['/home', '/settings/account'])(
	'preserves %s when a configured signed-in session is refreshed',
	async (path) => {
		sessionStorage.setItem('kucedr-onboarding-started', 'true');
		window.auth = authApi({
			status: 'signedIn',
			persistence: 'encrypted',
			user: { id: 'user-id', email: 'user@example.test' },
		});
		window.models = { text: { getProviderId: jest.fn(async () => 'provider') } } as never;
		window.agent = {
			getModelId: jest.fn(async () => 'model'),
		} as never;
		renderFlow(path);

		await waitFor(() => expect(window.models.text.getProviderId).toHaveBeenCalled());
		expect(screen.getByLabelText('Current route')).toHaveTextContent(path);
		expect(
			screen.queryByRole('heading', { name: 'One personal assistant. Unlimited tools.' })
		).not.toBeInTheDocument();
	}
);

it.each(['/home', '/settings/account'])(
	'restores %s after an authenticated app restart',
	async (path) => {
		window.auth = authApi({
			status: 'signedIn',
			persistence: 'encrypted',
			user: { id: 'user-id', email: 'user@example.test' },
		});
		window.models = { text: { getProviderId: jest.fn(async () => 'provider') } } as never;
		window.agent = {
			getModelId: jest.fn(async () => 'model'),
		} as never;

		renderFlow(path);

		await waitFor(() => expect(window.models.text.getProviderId).toHaveBeenCalled());
		expect(screen.getByLabelText('Current route')).toHaveTextContent(path);
		expect(
			screen.queryByRole('heading', { name: 'One personal assistant. Unlimited tools.' })
		).not.toBeInTheDocument();
	}
);

it('preserves home when a skipped local-only session is refreshed', async () => {
	const user = userEvent.setup();
	window.auth = authApi({ status: 'signedOut', persistence: 'encrypted' });
	window.models = { text: { getProviderId: jest.fn(async () => 'provider') } } as never;
	window.agent = {
		getModelId: jest.fn(async () => 'model'),
	} as never;
	const firstRender = renderFlow('/start');

	await user.click(await screen.findByRole('button', { name: 'Get started' }));
	await user.click(await screen.findByRole('button', { name: 'Skip' }));
	await waitFor(() => expect(window.win.openMain).toHaveBeenCalled());
	firstRender.unmount();

	renderFlow('/home');
	expect(await screen.findByLabelText('Current route')).toHaveTextContent('/home');
	expect(window.models.text.getProviderId.mock.calls.length).toBeGreaterThan(1);
	expect(
		screen.queryByRole('heading', { name: 'One personal assistant. Unlimited tools.' })
	).not.toBeInTheDocument();
});

it('moves from landing to auth without a back action or bottom navigation', async () => {
	const user = userEvent.setup();
	window.auth = authApi({ status: 'signedOut', persistence: 'encrypted' });
	renderFlow('/start');

	expect(await screen.findByText('Version 1.1.0')).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
	await user.click(await screen.findByRole('button', { name: 'Get started' }));
	expect(await screen.findByRole('heading', { name: 'Sign in to Kucedr' })).toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
	expect(screen.getByLabelText('Current route')).toHaveTextContent('/start');
});

it('keeps the landing step hidden until the session resolves', async () => {
	let resolveState: ((state: AuthState) => void) | undefined;
	window.auth = {
		...authApi({ status: 'loading', persistence: 'memory' }),
		getState: jest.fn(
			() =>
				new Promise<AuthState>((resolve) => {
					resolveState = resolve;
				})
		),
	};
	renderFlow('/start');

	expect(screen.getByLabelText('Loading application')).toBeInTheDocument();
	expect(window.models.text.getProviderId).not.toHaveBeenCalled();
	resolveState?.({ status: 'signedOut', persistence: 'memory' });
	expect(await screen.findByRole('button', { name: 'Get started' })).toBeEnabled();
});

it('takes a restored configured signed-in user directly to home', async () => {
	window.auth = authApi({
		status: 'signedIn',
		persistence: 'encrypted',
		user: { id: 'user-id', email: 'user@example.test' },
	});
	window.models = { text: { getProviderId: jest.fn(async () => 'provider') } } as never;
	window.agent = {
		getModelId: jest.fn(async () => 'model'),
	} as never;
	renderFlow('/start');

	await waitFor(() => expect(window.win.openMain).toHaveBeenCalled());
});

it('shows Welcome before setup for a restored unconfigured signed-in user', async () => {
	const user = userEvent.setup();
	window.auth = authApi({
		status: 'signedIn',
		persistence: 'memory',
		user: { id: 'user-id', email: 'user@example.test' },
	});
	renderFlow('/start');

	expect(await screen.findByRole('button', { name: 'Get started' })).toBeEnabled();
	expect(screen.queryByRole('heading', { name: 'Plugins' })).not.toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Get started' }));
	expect(await screen.findByRole('heading', { name: 'Plugins' })).toBeInTheDocument();
	expect(within(document.querySelector('header')!).getByRole('status')).toHaveTextContent('Plugins · 2 of 5');
	expect(screen.getByLabelText('Current route')).toHaveTextContent('/start');
});

it('takes skipped sign-in to home when configuration is complete', async () => {
	const user = userEvent.setup();
	window.auth = authApi({ status: 'signedOut', persistence: 'encrypted' });
	window.models = { text: { getProviderId: jest.fn(async () => 'provider') } } as never;
	window.agent = {
		getModelId: jest.fn(async () => 'model'),
	} as never;
	renderFlow('/start');

	await user.click(await screen.findByRole('button', { name: 'Get started' }));
	await user.click(await screen.findByRole('button', { name: 'Skip' }));
	await waitFor(() => expect(window.win.openMain).toHaveBeenCalled());
});

it('takes skipped sign-in to setup in place when configuration is incomplete', async () => {
	const user = userEvent.setup();
	window.auth = authApi({ status: 'signedOut', persistence: 'encrypted' });
	renderFlow('/start');

	await user.click(await screen.findByRole('button', { name: 'Get started' }));
	await user.click(await screen.findByRole('button', { name: 'Skip' }));
	expect(await screen.findByRole('heading', { name: 'Plugins' })).toBeInTheDocument();
	expect(screen.getByLabelText('Current route')).toHaveTextContent('/start');
	expect(localStorage.getItem('kucedr-auth-local-only')).toBe('true');
});

it('keeps a configured user in the app after signing out', async () => {
	const user = userEvent.setup();
	const pendingSetupCheck = new Promise<never>(() => undefined);
	window.auth = authApi({
		status: 'signedIn',
		persistence: 'encrypted',
		user: { id: 'user-id', email: 'user@example.test' },
	});
	window.models = {
		text: {
			getProviderId: jest.fn().mockResolvedValueOnce('provider').mockReturnValue(pendingSetupCheck),
		},
	} as never;
	window.agent = {
		getModelId: jest.fn().mockResolvedValueOnce('model').mockReturnValue(pendingSetupCheck),
	} as never;
	renderFlow('/home');

	await waitFor(() => expect(screen.getByLabelText('Current route')).toHaveTextContent('/home'));
	await user.click(screen.getByRole('link', { name: 'Account settings' }));
	expect(screen.getByLabelText('Current route')).toHaveTextContent('/settings/account');

	await user.click(screen.getByRole('button', { name: 'Sign out' }));
	await waitFor(() => expect(window.models.text.getProviderId).toHaveBeenCalledTimes(2));
	expect(screen.getByLabelText('Current route')).toHaveTextContent('/settings/account');
	expect(screen.queryByRole('heading', { name: 'Sign in to Kucedr' })).not.toBeInTheDocument();
});

it('moves a successful sign-in to setup in place', async () => {
	const user = userEvent.setup();
	const signedIn: AuthState = {
		status: 'signedIn',
		persistence: 'encrypted',
		user: { id: 'user-id', email: 'user@example.test' },
	};
	window.auth = authApi({ status: 'signedOut', persistence: 'encrypted' }, signedIn);
	renderFlow('/start');

	await user.click(await screen.findByRole('button', { name: 'Get started' }));
	await user.type(screen.getByLabelText('Email'), 'user@example.test');
	await user.type(screen.getByLabelText('Password'), 'valid-password');
	await user.click(screen.getByRole('button', { name: 'Sign in' }));

	expect(await screen.findByRole('heading', { name: 'Plugins' })).toBeInTheDocument();
	expect(screen.getByLabelText('Current route')).toHaveTextContent('/start');
});

it('leaves setup for home after configuration is refreshed', async () => {
	const user = userEvent.setup();
	let configured = false;
	window.auth = authApi({
		status: 'signedIn',
		persistence: 'encrypted',
		user: { id: 'user-id', email: 'user@example.test' },
	});
	window.models = {
		text: { getProviderId: jest.fn(async () => (configured ? 'provider' : undefined)) },
	} as never;
	window.agent = {
		getModelId: jest.fn(async () => (configured ? 'model' : '')),
	} as never;
	renderFlow('/start');

	await user.click(await screen.findByRole('button', { name: 'Get started' }));
	expect(await screen.findByRole('heading', { name: 'Plugins' })).toBeInTheDocument();
	configured = true;
	await user.click(screen.getByRole('button', { name: 'Refresh configuration' }));
	await waitFor(() => expect(window.win.openMain).toHaveBeenCalled());
});

it('continues to chat, goes back, saves on Continue, and opens the app only on Finish', async () => {
	const user = userEvent.setup();
	const provider = { id: 'openai', name: 'OpenAI', baseUrl: '' };
	const model = { id: 'test-model', name: 'Test model' };
	const initial = setupState.createInitialSetupState();
	initial.serviceStates.assistant = {
		providerId: provider.id,
		modelId: model.id,
		modelGroups: [{ provider, models: [model] }],
	};
	const initialSpy = jest.spyOn(setupState, 'createInitialSetupState').mockReturnValue(initial);
	const save = jest.fn(async () => {
		window.models.text.getProviderId = jest.fn(async () => provider.id);
		window.agent.getModelId = jest.fn(async () => model.id);
		return true;
	});
	const servicesSpy = jest
		.spyOn(setupServices, 'useSetupModelServices')
		.mockImplementation((state, dispatch) => {
			React.useEffect(() => {
				if (state.step === 'chat') dispatch({ type: 'SET_LOADING_MODELS', loading: false });
			}, [state.step, dispatch]);
			return { handleServiceChange: jest.fn(), handleSaveModels: save };
		});
	const providersSpy = jest.spyOn(providers, 'providerIdsFor').mockReturnValue(['custom']);
	const loadSpy = jest.spyOn(providers, 'loadModels').mockResolvedValue(undefined);
	window.auth = authApi({
		status: 'signedIn',
		persistence: 'memory',
		user: { id: 'user-id', email: 'user@example.test' },
	});
	window.provider = {
		list: jest.fn(async () => [
			{ id: 'custom', baseUrl: 'https://models.example/v1', apiKey: 'test-key', saved: true },
		]),
	} as never;
	try {
		renderFlow('/start');
		await user.click(await screen.findByRole('button', { name: 'Get started' }));
		expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
		await user.click(screen.getByRole('button', { name: 'Install chat provider' }));
		await user.click(screen.getByRole('button', { name: 'Continue' }));
		await user.click(await screen.findByRole('button', { name: 'Continue' }));
		expect(await screen.findByRole('heading', { name: 'Chat assistant' })).toBeInTheDocument();
		expect(within(document.querySelector('header')!).getByRole('status')).toHaveTextContent('Chat · 4 of 5');
		expect(save).not.toHaveBeenCalled();
		await user.click(screen.getByRole('button', { name: 'Back' }));
		expect(screen.getByRole('heading', { name: 'Connect a model' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
		await user.click(screen.getByRole('button', { name: 'Continue' }));
		expect(await screen.findByRole('heading', { name: 'Chat assistant' })).toBeInTheDocument();
		await user.click(screen.getByRole('button', { name: 'Continue' }));
		expect(await screen.findByRole('heading', { name: 'Choose permissions' })).toBeInTheDocument();
		expect(within(document.querySelector('header')!).getByRole('status')).toHaveTextContent('Permissions · 5 of 5');
		expect(window.win.openMain).not.toHaveBeenCalled();
		await user.click(screen.getByRole('button', { name: 'Finish' }));
		await waitFor(() => expect(window.win.openMain).toHaveBeenCalled());
		expect(save).toHaveBeenCalledTimes(1);
	} finally {
		initialSpy.mockRestore();
		servicesSpy.mockRestore();
		providersSpy.mockRestore();
		loadSpy.mockRestore();
	}
});
