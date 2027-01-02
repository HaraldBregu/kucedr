import { phrase } from '../phrase';

export function publicAuthError(error: unknown): Error {
	const record = typeof error === 'object' && error !== null ? error : {};
	const code = 'code' in record && typeof record.code === 'string' ? record.code : '';
	const messages: Record<string, string> = {
		invalid_credentials: phrase('authWrong'),
		email_not_confirmed: phrase('authUnconfirmed'),
		user_already_exists: phrase('authExists'),
		weak_password: phrase('authWeakPassword'),
		over_email_send_rate_limit: phrase('authTooManyEmails'),
		over_request_rate_limit: phrase('authTooManyAttempts'),
		same_password: phrase('authSamePassword'),
	};
	const mapped = messages[code] ?? phrase('accountFailed');
	const result = new Error(mapped);
	result.name = 'AuthError';
	return result;
}
