import type { CodingResponseEvent, CodingSessionBlock } from '../../shared/coding_types';
export type JournalEvent = {
	timestamp: string;
	event:
		| CodingResponseEvent
		| {
				type: 'prompt';
				runId: string;
				input: string;
				mode: 'agent' | 'shell';
				/** The skills offered to this run, so a result can be traced to the version that ran. */
				skills?: readonly { name: string; version?: string }[];
		  }
		| { type: 'seed'; blocks: readonly CodingSessionBlock[] };
};

export function transcript(entries: readonly JournalEvent[]): CodingSessionBlock[] {
	let blocks: CodingSessionBlock[] = [];
	const places = new Map<string, number>();
	const place = (block: CodingSessionBlock): void => {
		places.set(block.id, blocks.length);
		blocks.push(block);
	};
	const replace = <T extends CodingSessionBlock['type']>(
		type: T,
		id: string,
		change: (block: Extract<CodingSessionBlock, { type: T }>) => CodingSessionBlock
	): void => {
		const at = places.get(id);
		const block = at === undefined ? undefined : blocks[at];
		if (block?.type === type) blocks[at!] = change(block as Extract<CodingSessionBlock, { type: T }>);
	};
	for (const { event, timestamp } of entries) {
		if (event.type === 'seed') {
			blocks = [...event.blocks];
			places.clear();
			blocks.forEach((block, index) => places.set(block.id, index));
			continue;
		}
		if (event.type === 'prompt') {
			if (event.mode === 'agent')
				blocks.push({
					id: event.runId + '-user',
					type: 'message',
					role: 'user',
					content: event.input,
					timestamp,
				});
		} else if (event.type === 'text-delta') {
			const last = blocks.at(-1);
			if (
				last?.type === 'message' &&
				last.role === 'assistant' &&
				last.id.startsWith(event.runId + ':')
			)
				blocks[blocks.length - 1] = { ...last, content: last.content + event.delta };
			else
				blocks.push({
					id: event.runId + ':' + blocks.length,
					type: 'message',
					role: 'assistant',
					content: event.delta,
					timestamp,
				});
		} else if (event.type === 'tool-start') {
			place({
				id: event.runId + ':' + event.toolCallId,
				type: 'tool',
				toolName: event.toolName,
				status: 'running',
				timestamp,
			});
		} else if (event.type === 'tool-end') {
			replace('tool', event.runId + ':' + event.toolCallId, (b) => ({ ...b, status: event.isError ? 'failed' : 'succeeded' }));
		} else if (event.type === 'command-start') {
			place({
				id: event.runId + ':command:' + (event.commandId ?? 'shell'),
				type: 'command',
				command: event.command,
				output: '',
				status: 'failed',
				truncated: false,
				timestamp,
			});
		} else if (event.type === 'command-output') {
			replace('command', event.runId + ':command:' + (event.commandId ?? 'shell'), (b) => ({ ...b, output: b.output + event.delta }));
		} else if (event.type === 'command-end') {
			replace('command', event.runId + ':command:' + (event.commandId ?? 'shell'), (b) => ({
				...b,
				exitCode: event.exitCode,
				truncated: event.truncated,
				status: event.cancelled ? 'cancelled' : event.exitCode === 0 ? 'succeeded' : 'failed',
			}));
		} else if (event.type === 'interaction') {
			place({
				id: event.requestId,
				type: 'interaction',
				toolName: event.toolName,
				input: event.input,
				status: 'cancelled',
				timestamp,
			});
		} else if (event.type === 'interaction-resolved') {
			replace('interaction', event.requestId, (b) => ({ ...b, status: event.approved ? 'approved' : 'denied' }));
		}
	}
	return blocks.map((b) =>
		b.type === 'tool' && b.status === 'running' ? { ...b, status: 'failed' } : b
	);
}
