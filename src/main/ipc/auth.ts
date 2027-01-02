import type { AuthCredentials, SignUpInput } from '../../shared/auth_types';
import { AuthChannels } from '../../shared/ipc_channels_definitions';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthService } from '../cloud/service';
import { checkout } from '../cloud/supabase/checkout';
import { accountCredits } from '../cloud/supabase/credits';
import { accountUsage } from '../cloud/supabase/usage';
import type { AppRegistry } from '../apps/app_registry';
import type { EventBus } from '../event_bus';
import { openExternal } from '../handoff';
import { requireUnrestrictedNetwork } from '../privacy/state';
import type { WindowContextManager } from '../window_context';
import { registerCommandWithEvent, registerQueryWithEvent } from './core/gateway';
import type { IpcModule } from './core/module';
import { TrustedRenderer } from './core/trusted';
import { phrase } from '../phrase';

export interface AuthIpcDeps {
	auth: AuthService;
	client?: SupabaseClient;
	windows: WindowContextManager;
	apps: AppRegistry;
}

export class AuthIpc implements IpcModule<AuthIpcDeps> {
	readonly name = 'auth';

	register({ auth, client, windows, apps }: AuthIpcDeps, _eventBus: EventBus): void {
		const trusted = new TrustedRenderer(windows, apps);
		auth.onStateChanged((state) => trusted.broadcast(AuthChannels.stateChanged, state));
		registerQueryWithEvent(AuthChannels.getState, (event) => {
			trusted.assert(event);
			return auth.getState();
		});
		registerCommandWithEvent(AuthChannels.signIn, (event, value) => {
			trusted.assert(event);
			return auth.signIn(this.credentials(value));
		});
		registerCommandWithEvent(AuthChannels.signInWithGoogle, async (event) => {
			trusted.assert(event);
			requireUnrestrictedNetwork();
			await openExternal(await auth.signInWithGoogle());
		});
		registerCommandWithEvent(AuthChannels.signUp, (event, value) => {
			trusted.assert(event);
			return auth.signUp(this.signUp(value));
		});
		registerCommandWithEvent(AuthChannels.resendConfirmation, (event, value) => {
			trusted.assert(event);
			return auth.resendConfirmation(this.email(value));
		});
		registerCommandWithEvent(AuthChannels.requestPasswordReset, (event, value) => {
			trusted.assert(event);
			return auth.requestPasswordReset(this.email(value));
		});
		registerCommandWithEvent(AuthChannels.updatePassword, (event, value) => {
			trusted.assert(event);
			return auth.updatePassword(this.newPassword(value));
		});
		registerCommandWithEvent(AuthChannels.signOut, (event) => {
			trusted.assert(event);
			return auth.signOut();
		});
		registerQueryWithEvent(AuthChannels.usage, (event) => {
			trusted.assert(event);
			return client && auth.getSignedInUserId() ? accountUsage(client) : null;
		});
		registerQueryWithEvent(AuthChannels.credits, (event) => {
			trusted.assert(event);
			return client && auth.getSignedInUserId() ? accountCredits(client) : null;
		});
		registerCommandWithEvent(AuthChannels.buyCredits, async (event, pack) => {
			trusted.assert(event);
			requireUnrestrictedNetwork();
			if (!client || !auth.getSignedInUserId()) throw new Error(phrase('accountUnavailable'));
			await openExternal(await checkout(client, pack));
		});
	}

	private credentials(value: unknown): AuthCredentials {
		const record = this.record(value);
		return { email: this.email(record.email), password: this.currentPassword(record.password) };
	}

	private signUp(value: unknown): SignUpInput {
		const record = this.record(value);
		const credentials = {
			email: this.email(record.email),
			password: this.newPassword(record.password),
		};
		if (record.displayName === undefined) return credentials;
		if (typeof record.displayName !== 'string' || record.displayName.trim().length > 80) {
			throw new Error(phrase('displayName'));
		}
		return { ...credentials, displayName: record.displayName.trim() || undefined };
	}

	private record(value: unknown): Record<string, unknown> {
		if (!value || typeof value !== 'object' || Array.isArray(value)) {
			throw new Error('Authentication input is invalid.');
		}
		return value as Record<string, unknown>;
	}

	private email(value: unknown): string {
		if (
			typeof value !== 'string' ||
			value.length > 254 ||
			!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
		) {
			throw new Error(phrase('emailInvalid'));
		}
		return value.trim().toLowerCase();
	}

	private currentPassword(value: unknown): string {
		if (typeof value !== 'string' || value.length === 0) {
			throw new Error(phrase('passwordRequired'));
		}
		return value;
	}

	private newPassword(value: unknown): string {
		if (typeof value !== 'string' || value.length < 8 || value.length > 1024) {
			throw new Error(phrase('passwordShort'));
		}
		return value;
	}
}
