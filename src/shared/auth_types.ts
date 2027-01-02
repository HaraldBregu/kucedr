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
	purchased: number;
	periodStart: string;
	periodEnd: string;
	byKind: { llm: number; tts: number; stt: number; image: number };
}

export interface CreditPack {
	id: string;
	credits: number;
	amount: number;
	currency: string;
}

export interface CreditPurchase {
	id: string;
	credits: number;
	reversed: number;
	amount: number;
	currency: string;
	createdAt: string;
}

export interface AccountCredits {
	packs: CreditPack[];
	purchases: CreditPurchase[];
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
	credits: () => Promise<AccountCredits | null>;
	buyCredits: (pack: string) => Promise<void>;
	onStateChanged: (callback: (state: AuthState) => void) => () => void;
}
