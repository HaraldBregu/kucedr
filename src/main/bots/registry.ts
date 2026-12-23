import { z } from 'zod';
import type { RemoteBot } from '../../shared/messaging';
import { phrase } from '../phrase';

export const BOT_REGISTRY_URL = 'https://raw.githubusercontent.com/Kucedr/bot-registry/main/bots.json';

const FRESH_MS = 5 * 60_000;

const entry = z.object({
	id: z.string().uuid(),
	name: z.string().trim().min(1).max(60),
	description: z.string().trim().max(300).default(''),
	address: z.string().uuid(),
});

let cached: { at: number; bots: RemoteBot[] } | undefined;

// The bots anyone can hand a task to, as listed in the public registry file; a malformed entry is left out.
export async function botRegistry(): Promise<RemoteBot[]> {
	if (cached && Date.now() - cached.at < FRESH_MS) return cached.bots;
	const response = await fetch(BOT_REGISTRY_URL);
	if (!response.ok) throw new Error(phrase('botRegistryStatus', { status: response.status }));
	const listed: unknown = await response.json();
	const bots = (Array.isArray(listed) ? listed : []).flatMap((item) => {
		const bot = entry.safeParse(item);
		return bot.success ? [{ ...bot.data, id: bot.data.id.toLowerCase(), address: bot.data.address.toLowerCase() }] : [];
	});
	cached = { at: Date.now(), bots };
	return bots;
}
