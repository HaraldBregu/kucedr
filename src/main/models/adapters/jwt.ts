import crypto from 'node:crypto';

// A key pair given as "accessKey:secretKey" signs a short-lived HS256 token for each request.
export function accessKeyToken(accessKey: string, secretKey: string): string {
	const now = Math.floor(Date.now() / 1000);
	const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
	const payload = Buffer.from(JSON.stringify({ iss: accessKey, exp: now + 1800, nbf: now - 5 })).toString('base64url');
	const signature = crypto.createHmac('sha256', secretKey).update(`${header}.${payload}`).digest('base64url');
	return `${header}.${payload}.${signature}`;
}
