import { createHash, randomBytes } from 'node:crypto';
import { openExternal } from '../handoff';
import { startOauthCallbackServer } from '../mcp/mcp_oauth_callback';
import type { LoggerService } from '../shared';
import { phrase } from '../phrase';

/** Signs in through the provider's browser login (PKCE, loopback redirect) and returns its access token. */
export async function login(
	authorizeUrl: string,
	tokenUrl: string,
	logger: Pick<LoggerService, 'info'>
): Promise<string> {
	const state = randomBytes(32).toString('hex');
	const verifier = randomBytes(32).toString('base64url');
	const callback = await startOauthCallbackServer(state, undefined, 'http://127.0.0.1:0/callback');
	try {
		const url = new URL(authorizeUrl);
		url.searchParams.set('redirect_uri', callback.redirectUrl);
		url.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'));
		url.searchParams.set('code_challenge_method', 'S256');
		url.searchParams.set('state', state);
		await openExternal(url.toString());
		const response = await fetch(tokenUrl, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ code: await callback.code, code_verifier: verifier }),
			signal: AbortSignal.timeout(30_000),
		});
		if (!response.ok) throw new Error(phrase('signInStatus', { status: response.status }));
		const body = (await response.json()) as Record<string, unknown>;
		logger.info('ProviderLogin', 'Token response', {
			fields: Object.keys(body),
			expiresIn: body.expires_in,
		});
		// ponytail: token field unverified without an EU Login account; drop the fallbacks once seen.
		const token = body.access_token ?? body.api_key ?? body.token;
		if (typeof token !== 'string' || !token.trim()) throw new Error(phrase('signInNoToken'));
		return token.trim();
	} finally {
		callback.close();
	}
}
