import type { McpData } from '../../../../shared/mcp_types';
import { close, connect, type McpClient } from '../../../mcp';
import { privacyChanged } from '../../../privacy/state';
import { MCP_CONNECT_TIMEOUT_MS } from './limits';

const IDLE_MS = 5 * 60_000;

export interface PooledMcpClient {
	readonly client: Promise<McpClient>;
	dropped: boolean;
}

interface Entry extends PooledMcpClient {
	readonly id: string;
	readonly identity: string;
	users: number;
	timer?: NodeJS.Timeout;
}

/**
 * MCP connections shared by runs, so a follow-up turn does not start a server again. A run
 * holds its connection until it ends; the connection closes five idle minutes after the last
 * run lets go, at once when its settings or its plugin changed or it failed, and when the privacy
 * route changes.
 */
class McpPool {
	private readonly entries = new Map<string, Entry>();

	acquire(id: string, data: McpData): PooledMcpClient {
		const identity = JSON.stringify(data);
		let entry = this.entries.get(id);
		if (!entry || entry.identity !== identity) {
			if (entry) this.detach(entry);
			const created: Entry = {
				id,
				identity,
				users: 0,
				dropped: false,
				client: connect(id, data, MCP_CONNECT_TIMEOUT_MS),
			};
			created.client.then(
				(client) => {
					const previous = client.onclose;
					client.onclose = () => {
						previous?.();
						this.drop(created);
					};
				},
				() => this.drop(created)
			);
			this.entries.set(id, created);
			entry = created;
		}
		clearTimeout(entry.timer);
		entry.users += 1;
		return entry;
	}

	release(pooled: PooledMcpClient): void {
		const entry = pooled as Entry;
		entry.users = Math.max(0, entry.users - 1);
		if (entry.users > 0 || entry.dropped) return;
		if (this.entries.get(entry.id) !== entry) return this.drop(entry);
		entry.timer = setTimeout(() => this.drop(entry), IDLE_MS);
		entry.timer.unref();
	}

	drop(pooled: PooledMcpClient): void {
		const entry = pooled as Entry;
		clearTimeout(entry.timer);
		if (this.entries.get(entry.id) === entry) this.entries.delete(entry.id);
		if (entry.dropped) return;
		entry.dropped = true;
		void entry.client.then(close).catch(() => undefined);
	}

	forget(id: string): void {
		const entry = this.entries.get(id);
		if (entry) this.detach(entry);
	}

	closeAll(): void {
		for (const entry of [...this.entries.values()]) this.drop(entry);
	}

	private detach(entry: Entry): void {
		this.entries.delete(entry.id);
		if (entry.users === 0) this.drop(entry);
	}
}

export const mcpPool = new McpPool();

privacyChanged.on('change', () => mcpPool.closeAll());
