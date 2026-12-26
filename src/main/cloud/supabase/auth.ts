import {
	type AuthChangeEvent,
	type Session,
	type SupabaseClient,
	type User,
} from '@supabase/supabase-js';
import type { AuthCredentials, SignUpInput } from '../../../shared/auth_types';
import type { AccountProvider, AccountSession, AccountSessionEvent, AccountUser } from '../account';
import type { CloudConfig } from '../config';
import { publicAuthError } from '../error';
import type { AuthStorage } from '../session';
import { phrase } from '../../phrase';

export const SIGN_OUT_MS = 5_000;
const RESTORE_MS = 3_000;

export class SupabaseAccountProvider implements AccountProvider {
	constructor(
		private readonly client: SupabaseClient,
		private readonly config: CloudConfig,
		private readonly storage: AuthStorage
	) {}

	get persistence(): 'encrypted' | 'memory' {
		return this.storage.persistence;
	}

	get host(): string {
		return new URL(this.config.url).host;
	}

	subscribe(
		listener: (event: AccountSessionEvent, session: AccountSession | null) => void
	): () => void {
		const subscription = this.client.auth.onAuthStateChange((event, session) => {
			if (event === 'INITIAL_SESSION') return;
			listener(this.event(event), session ? this.session(session) : null);
		}).data.subscription;
		return () => subscription.unsubscribe();
	}

	async restore(): Promise<AccountSession | null> {
		let timeout: ReturnType<typeof setTimeout> | undefined;
		try {
			const result = await Promise.race([
				this.client.auth.getSession(),
				new Promise<null>((resolve) => {
					timeout = setTimeout(() => resolve(null), RESTORE_MS);
				}),
			]);
			return result?.data.session ? this.session(result.data.session) : this.saved();
		} finally {
			if (timeout) clearTimeout(timeout);
		}
	}

	async signIn(credentials: AuthCredentials): Promise<AccountSession> {
		const { data, error } = await this.client.auth.signInWithPassword(credentials);
		if (error) throw publicAuthError(error);
		return this.session(data.session);
	}

	async signInWithGoogle(): Promise<string> {
		const { data, error } = await this.client.auth.signInWithOAuth({
			provider: 'google',
			options: {
				redirectTo: this.config.redirectUrl,
				skipBrowserRedirect: true,
			},
		});
		if (error) throw publicAuthError(error);
		const url = new URL(data.url);
		if (
			url.origin !== this.config.url ||
			url.pathname !== '/auth/v1/authorize' ||
			url.username ||
			url.password
		) {
			throw new Error(phrase('signInUrl'));
		}
		return url.toString();
	}

	async signUp(input: SignUpInput): Promise<AccountSession | null> {
		const { email, password, displayName } = input;
		const { data, error } = await this.client.auth.signUp({
			email,
			password,
			options: {
				emailRedirectTo: this.config.redirectUrl,
				data: displayName ? { display_name: displayName } : undefined,
			},
		});
		if (error) throw publicAuthError(error);
		return data.session ? this.session(data.session) : null;
	}

	async resendConfirmation(email: string): Promise<void> {
		const { error } = await this.client.auth.resend({
			type: 'signup',
			email,
			options: { emailRedirectTo: this.config.redirectUrl },
		});
		if (error) throw publicAuthError(error);
	}

	async requestPasswordReset(email: string): Promise<void> {
		const { error } = await this.client.auth.resetPasswordForEmail(email, {
			redirectTo: this.config.redirectUrl,
		});
		if (error) throw publicAuthError(error);
	}

	async updatePassword(password: string): Promise<AccountUser> {
		const { data, error } = await this.client.auth.updateUser({ password });
		if (error) throw publicAuthError(error);
		return this.user(data.user);
	}

	async signOut(): Promise<void> {
		let timeout: ReturnType<typeof setTimeout> | undefined;
		const result = await Promise.race([
			this.client.auth.signOut({ scope: 'local' }),
			new Promise<null>((resolve) => {
				timeout = setTimeout(() => resolve(null), SIGN_OUT_MS);
			}),
		]).finally(() => clearTimeout(timeout));
		if (!result || result.error) this.storage.clear();
		if (result?.error) throw publicAuthError(result.error);
	}

	async exchangeCode(code: string): Promise<AccountSession> {
		const key = `${this.key}-code-verifier`;
		const verifier = this.storage.getItem(key);
		const { data, error } = await this.client.auth.exchangeCodeForSession(code);
		if (error) {
			if (verifier !== null && this.storage.getItem(key) === null) this.storage.setItem(key, verifier);
			throw publicAuthError(error);
		}
		return this.session(data.session);
	}

	destroy(): void {
		this.client.auth.stopAutoRefresh();
	}

	private get key(): string {
		return `sb-${new URL(this.config.url).hostname.split('.')[0]}-auth-token`;
	}

	private saved(): AccountSession | null {
		const session = JSON.parse(this.storage.getItem(this.key) ?? 'null') as Session | null;
		return session ? this.session(session) : null;
	}

	private event(event: AuthChangeEvent): AccountSessionEvent {
		return event === 'PASSWORD_RECOVERY' ? 'recovery' : 'session';
	}

	private session(session: Session): AccountSession {
		return { accessToken: session.access_token, user: this.user(session.user) };
	}

	private user(user: User): AccountUser {
		const displayName = user.user_metadata.display_name;
		const avatarPath = user.user_metadata.avatar_path;
		return {
			id: user.id,
			email: user.email ?? '',
			...(typeof displayName === 'string' ? { displayName } : {}),
			...(typeof avatarPath === 'string' ? { avatarPath } : {}),
		};
	}
}
