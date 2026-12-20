export type AuthStatus =
	| 'loading'
	| 'unconfigured'
	| 'signedOut'
	| 'confirmationRequired'
	| 'signedIn'
	| 'recovery';

export interface AuthUser {
	id: string;
	email: string;
	displayName?: string;
	avatarPath?: string;
}

export interface AuthState {
	error?: string;
	status: AuthStatus;
	user?: AuthUser;
	email?: string;
	persistence: 'encrypted' | 'memory';
	host?: string;
}

export interface AuthCredentials {
	email: string;
	password: string;
}

export interface SignUpInput extends AuthCredentials {
	displayName?: string;
}

export interface AccountUsage {
	monthlyTokens: number;
	used: number;
	remaining: number;
	periodStart: string;
	periodEnd: string;
	byKind: { llm: number; tts: number; stt: number; image: number };
}

export interface AuthApi {
	getState: () => Promise<AuthState>;
	signIn: (credentials: AuthCredentials) => Promise<AuthState>;
	signInWithGoogle: () => Promise<void>;
	signUp: (input: SignUpInput) => Promise<AuthState>;
	resendConfirmation: (email: string) => Promise<void>;
	requestPasswordReset: (email: string) => Promise<void>;
	updatePassword: (password: string) => Promise<AuthState>;
	signOut: () => Promise<AuthState>;
	usage: () => Promise<AccountUsage | null>;
	onStateChanged: (callback: (state: AuthState) => void) => () => void;
}
