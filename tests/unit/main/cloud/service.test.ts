import type {
	AccountProvider,
	AccountSession,
	AccountSessionEvent,
} from '../../../../src/main/cloud/account';
import { AuthService } from '../../../../src/main/cloud/service';

const staleSession: AccountSession = {
	accessToken: 'stale-secret',
	user: { id: 'stale-user', email: 'stale@example.test' },
};
const currentSession: AccountSession = {
	accessToken: 'current-secret',
	user: { id: 'current-user', email: 'current@example.test' },
};

function accountProvider(overrides: Partial<AccountProvider> = {}): AccountProvider {
	return {
		persistence: 'encrypted',
		subscribe: jest.fn(() => jest.fn()),
		restore: jest.fn(async () => null),
		signIn: jest.fn(async () => currentSession),
		signInWithGoogle: jest.fn(async () => 'https://accounts.example.test'),
		signUp: jest.fn(async () => currentSession),
		resendConfirmation: jest.fn(async () => undefined),
		requestPasswordReset: jest.fn(async () => undefined),
		updatePassword: jest.fn(async () => currentSession.user),
		signOut: jest.fn(async () => undefined),
		exchangeCode: jest.fn(async () => currentSession),
		destroy: jest.fn(),
		...overrides,
	};
}

it('does not let a delayed restore overwrite a newer provider session event', async () => {
	let emit!: (event: AccountSessionEvent, session: AccountSession | null) => void;
	let resolveRestore!: (session: AccountSession | null) => void;
	const provider = accountProvider({
		subscribe: jest.fn((listener) => {
			emit = listener;
			return jest.fn();
		}),
		restore: jest.fn(
			() =>
				new Promise<AccountSession | null>((resolve) => {
					resolveRestore = resolve;
				})
		),
	});
	const service = new AuthService(provider, { accept: () => true, clear: jest.fn() });

	const initializing = service.initialize();
	emit('session', currentSession);
	resolveRestore(staleSession);
	await initializing;

	expect(service.getState()).toEqual({
		status: 'signedIn',
		persistence: 'encrypted',
		user: currentSession.user,
	});
	expect(service.getAccessToken()).toBe('current-secret');
});

it('limits a recovery session to recovery operations', async () => {
	let emit!: (event: AccountSessionEvent, session: AccountSession | null) => void;
	const provider = accountProvider({
		subscribe: jest.fn((listener) => {
			emit = listener;
			return jest.fn();
		}),
	});
	const service = new AuthService(provider, { accept: () => true, clear: jest.fn() });
	await service.initialize();

	emit('recovery', currentSession);

	expect(service.getState()).toEqual({
		status: 'recovery',
		persistence: 'encrypted',
		user: currentSession.user,
	});
	expect(service.getAccessToken()).toBeNull();
	expect(service.getSignedInUserId()).toBeUndefined();
});

it('notifies session listeners when a device account mismatch rejects a session', async () => {
	const provider = accountProvider({ restore: jest.fn(async () => currentSession) });
	const binding = { accept: () => false, clear: jest.fn() };
	const service = new AuthService(provider, binding);
	const listener = jest.fn();
	service.onSessionChanged(listener);

	await service.initialize();

	expect(listener).toHaveBeenCalledWith(null);
	expect(service.getState()).toEqual({ status: 'signedOut', persistence: 'encrypted' });
	expect(binding.clear).not.toHaveBeenCalled();
});

it('keeps provider tokens out of public auth state', async () => {
	const service = new AuthService(
		accountProvider({ restore: jest.fn(async () => currentSession) }),
		{ accept: () => true, clear: jest.fn() }
	);

	await service.initialize();

	expect(service.getState()).toEqual({
		status: 'signedIn',
		persistence: 'encrypted',
		user: currentSession.user,
	});
	expect(JSON.stringify(service.getState())).not.toMatch(/current-secret|accessToken/);
});

it('publishes safe callback failures and clears them when Google sign-in retries', async () => {
	const provider = accountProvider({
		exchangeCode: jest
			.fn()
			.mockRejectedValueOnce(new Error('provider-secret'))
			.mockResolvedValue(currentSession),
	});
	const service = new AuthService(provider, { accept: () => true, clear: jest.fn() });
	await service.initialize();
	const listener = jest.fn();
	service.onStateChanged(listener);

	await expect(service.handleDeepLink('kucedr://auth/callback?code=expired')).rejects.toThrow(
		'Sign-in could not be completed. Please try again.'
	);
	expect(listener).toHaveBeenLastCalledWith({
		status: 'signedOut',
		persistence: 'encrypted',
		error: 'Sign-in could not be completed. Please try again.',
	});
	expect(JSON.stringify(service.getState())).not.toContain('provider-secret');

	await service.signInWithGoogle();
	expect(service.getState()).not.toHaveProperty('error');
	await service.handleDeepLink('kucedr://auth/callback?code=valid');
	expect(service.getState()).toEqual({
		status: 'signedIn',
		persistence: 'encrypted',
		user: currentSession.user,
	});
});

it('allows a different account to sign in after an explicit sign-out', async () => {
	const binding = { accept: jest.fn(() => true), clear: jest.fn() };
	const provider = accountProvider({ restore: jest.fn(async () => staleSession) });
	const service = new AuthService(provider, binding);
	await service.initialize();

	await service.signOut();
	await service.signIn({ email: currentSession.user.email, password: 'password' });

	expect(binding.clear).toHaveBeenCalledTimes(1);
	expect(binding.accept).toHaveBeenNthCalledWith(1, staleSession.user.id);
	expect(binding.accept).toHaveBeenNthCalledWith(2, currentSession.user.id);
	expect(service.getState()).toEqual({
		status: 'signedIn',
		persistence: 'encrypted',
		user: currentSession.user,
	});
});

it('replaces a stale account binding when a Google callback signs in another account', async () => {
	let emit!: (event: AccountSessionEvent, session: AccountSession | null) => void;
	let boundUserId = staleSession.user.id;
	const binding = {
		accept: jest.fn((userId: string) => {
			if (boundUserId && boundUserId !== userId) return false;
			boundUserId = userId;
			return true;
		}),
		clear: jest.fn(() => {
			boundUserId = '';
		}),
	};
	const provider = accountProvider({
		restore: jest.fn(async () => staleSession),
		subscribe: jest.fn((listener) => {
			emit = listener;
			return jest.fn();
		}),
		exchangeCode: jest.fn(async () => {
			emit('session', currentSession);
			return currentSession;
		}),
	});
	const service = new AuthService(provider, binding);
	await service.initialize();

	await expect(
		service.handleDeepLink('kucedr://auth/callback?code=google-authorization-code')
	).resolves.toEqual({
		status: 'signedIn',
		persistence: 'encrypted',
		user: currentSession.user,
	});

	expect(binding.clear).toHaveBeenCalledTimes(1);
	expect(provider.signOut).not.toHaveBeenCalled();
});

it.each([
	['kucedr://auth/other?code=valid'],
	['kucedr://plugins/callback?code=valid'],
	['https://auth/callback?code=valid'],
	['kucedr://auth/callback?error=access_denied&code=valid'],
	['kucedr://auth/callback'],
	[`kucedr://auth/callback?code=${'a'.repeat(2049)}`],
	['not a link'],
])('leaves the signed-in account alone for the link %s', async (link) => {
	const provider = accountProvider({ restore: jest.fn(async () => staleSession) });
	const service = new AuthService(provider, { accept: () => true, clear: jest.fn() });
	await service.initialize();

	await expect(service.handleDeepLink(link)).rejects.toThrow('Sign-in could not be completed');
	expect(provider.exchangeCode).not.toHaveBeenCalled();
	expect(service.getState()).toMatchObject({ status: 'signedIn', user: staleSession.user });
	expect(service.getAccessToken()).toBe('stale-secret');
});

it('signs out on this device also when the server cannot be reached, and stays signed out', async () => {
	let emit!: (event: AccountSessionEvent, session: AccountSession | null) => void;
	const provider = accountProvider({
		restore: jest.fn(async () => currentSession),
		signOut: jest.fn(async () => {
			throw new Error('offline');
		}),
		subscribe: jest.fn((listener) => {
			emit = listener;
			return jest.fn();
		}),
	});
	const service = new AuthService(provider, { accept: () => true, clear: jest.fn() });
	await service.initialize();

	await expect(service.signOut()).resolves.toMatchObject({ status: 'signedOut' });
	emit('session', currentSession);
	expect(service.getState().status).toBe('signedOut');
	expect(service.getAccessToken()).toBeNull();
});

it('waits for the confirmation of a new account and changes no password without a session', async () => {
	const provider = accountProvider({ signUp: jest.fn(async () => null) });
	const service = new AuthService(provider, { accept: () => true, clear: jest.fn() });
	await service.initialize();

	await expect(service.signUp({ email: 'new@example.test', password: 'password' })).resolves.toEqual({
		status: 'confirmationRequired',
		email: 'new@example.test',
		persistence: 'encrypted',
	});
	expect(service.getSignedInUserId()).toBeUndefined();
	await expect(service.updatePassword('another password')).rejects.toThrow();
	expect(provider.updatePassword).not.toHaveBeenCalled();
});

it('signs in to nothing in a build without an account service', async () => {
	const service = new AuthService(null);
	await service.initialize();
	await service.restored;

	expect(service.getState()).toEqual({ status: 'unconfigured', persistence: 'memory' });
	await expect(service.signIn({ email: 'a@example.test', password: 'password' })).rejects.toThrow();
	await expect(service.signOut()).resolves.toMatchObject({ status: 'signedOut' });
});
