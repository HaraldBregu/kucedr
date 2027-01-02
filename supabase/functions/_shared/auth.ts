import { database } from './database.ts';

export async function authenticate(request: Request) {
	const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
	if (!token) throw new Error('Missing account token');
	const client = database();
	const { data, error } = await client.auth.getUser(token);
	if (error || !data.user) throw new Error('Invalid account token');
	return { ownerId: data.user.id, user: data.user, database: client };
}
