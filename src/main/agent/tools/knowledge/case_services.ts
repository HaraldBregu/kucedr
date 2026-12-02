import { createHash } from 'node:crypto';
import { z } from 'zod';
import { caseServiceKey } from '../../../case/services';
import { logCase } from '../../../case/log';
import { currentWorkspace } from '../../../workspaces/current';
import { saveCapture } from '../web/browser/record';
import { tool } from '../tool';

// Sends one request to the case's chosen service and keeps the answer as a capture of the case.
async function ask(service: string, url: string, init: RequestInit, label: string, missing = false): Promise<{ data: unknown; capture: string }> {
	const workspace = currentWorkspace();
	const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
	const text = await response.text();
	if (!response.ok && !(missing && response.status === 404)) throw new Error(`${service} answered ${response.status}: ${text.slice(0, 300)}`);
	const saved = await saveCapture('source', Buffer.from(text).toString('base64'), {
		url,
		title: label,
		route: 'direct',
		workspace: workspace.id,
	});
	logCase('service', { service, request: label });
	return { data: JSON.parse(text) as unknown, capture: saved.path };
}

export const screenEntityTool = tool({
	id: 'screen_entity',
	category: 'knowledge',
	name: 'Screen a name',
	description:
		'In a sealed case with a screening service set up (OpenSanctions, with the firm\'s own key): check a person or company name against sanctions, PEP and watch lists. The answer is kept as a capture of the case; cite it. Matches are candidates, not findings.',
	inputSchema: z.object({
		name: z.string().min(2).max(200).describe('The name to screen.'),
		kind: z.enum(['Person', 'Company']).describe('What the name belongs to.'),
		country: z.string().max(2).optional().describe('ISO country code, when known.'),
		birthDate: z.string().max(10).optional().describe('Person: birth date or year, when known.'),
	}),
	execute: async ({ name, kind, country, birthDate }) => {
		const { key } = caseServiceKey(currentWorkspace(), 'screening');
		const properties = {
			name: [name],
			...(country ? { country: [country] } : {}),
			...(birthDate ? { birthDate: [birthDate] } : {}),
		};
		const { data, capture } = await ask(
			'opensanctions',
			'https://api.opensanctions.org/match/default',
			{
				method: 'POST',
				headers: { Authorization: `ApiKey ${key}`, 'content-type': 'application/json' },
				body: JSON.stringify({ queries: { q: { schema: kind, properties } } }),
			},
			`Screening: ${name}`
		);
		const results = ((data as { responses?: { q?: { results?: Record<string, unknown>[] } } }).responses?.q?.results ?? [])
			.slice(0, 10)
			.map((hit) => ({ id: hit.id, caption: hit.caption, schema: hit.schema, score: hit.score, datasets: hit.datasets }));
		return JSON.stringify({ capture, matches: results });
	},
});

export const scanLinkTool = tool({
	id: 'scan_link',
	category: 'knowledge',
	name: 'Scan a link',
	description:
		'In a sealed case with a link scanner set up (urlscan.io or VirusTotal, with the firm\'s own key), instead of opening a suspicious link: urlscan.io runs a private scan of it; VirusTotal looks up the SHA-256 of the link or of a file in what it already knows, and sees the hash it is asked about. The answer is kept as a capture of the case.',
	inputSchema: z.object({
		url: z.string().url().optional().describe('The link to scan.'),
		sha256: z.string().regex(/^[a-f0-9]{64}$/i).optional().describe('VirusTotal: a file hash to look up.'),
	}),
	execute: async ({ url, sha256 }) => {
		if (!url && !sha256) throw new Error('Give a url or a sha256.');
		const { service, key } = caseServiceKey(currentWorkspace(), 'scanning');
		if (service === 'urlscan') {
			if (!url) throw new Error('urlscan.io scans links, not file hashes.');
			const { data, capture } = await ask(
				'urlscan',
				'https://urlscan.io/api/v1/scan/',
				{ method: 'POST', headers: { 'API-Key': key, 'content-type': 'application/json' }, body: JSON.stringify({ url, visibility: 'private' }) },
				`Private scan: ${url}`
			);
			return JSON.stringify({ capture, ...(data as object), note: 'The scan runs on urlscan.io; its result page is ready in about a minute.' });
		}
		// A lookup only: a submission would join VirusTotal's shared dataset.
		const hashed = sha256 ?? createHash('sha256').update(url ?? '').digest('hex');
		const { data, capture } = await ask(
			'virustotal',
			`https://www.virustotal.com/api/v3/${sha256 ? 'files' : 'urls'}/${hashed}`,
			{ headers: { 'x-apikey': key } },
			sha256 ? `File lookup: ${sha256}` : `Link lookup: ${url}`,
			true
		);
		const stats = (data as { data?: { attributes?: { last_analysis_stats?: unknown } } }).data?.attributes?.last_analysis_stats;
		return JSON.stringify({ capture, ...(stats ? { stats } : { note: 'Not known to VirusTotal.' }), hashed });
	},
});
