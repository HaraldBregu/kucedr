import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const getMcpServers = jest.fn(() => ({
	fixture: {
		type: 'stdio',
		command: process.execPath,
		args: [path.resolve('tests/fixtures/mcp-server.mjs')],
	},
}));

jest.mock('../../../../src/main/mcp/mcp_store', () => ({
	getMcpServers,
	getMcpOauth: () => ({}),
	saveMcpOauth: () => undefined,
}));

import { connect } from '../../../../src/main/mcp/mcp_client_connect';
import { testMcpServer } from '../../../../src/main/mcp/mcp_server_test';
import { stopPlugin } from '../../../../src/main/plugins/plugins_stop';
import { pluginWorkers } from '../../../../src/main/plugins/plugins_workers';

describe('local stdio MCP integration', () => {
	it('connects to a real process and discovers its tools', async () => {
		await expect(testMcpServer('fixture')).resolves.toMatchObject({
			ok: true,
			tools: ['ping'],
			toolCount: 1,
		});
	}, 10_000);

	it('ends the process of a server when the plugin it belongs to is updated or removed', async () => {
		const plugin = realpathSync(mkdtempSync(path.join(tmpdir(), 'kucedr-stdio-')));
		const { command, args } = getMcpServers().fixture;
		const client = await connect('fixture', { type: 'stdio', command, args, cwd: plugin });
		try {
			const { pid } = client.transport as unknown as { pid: number };
			const closed = jest.fn();
			const previous = client.onclose;
			client.onclose = () => {
				previous?.();
				closed();
			};
			expect([...pluginWorkers].map(({ folder }) => folder)).toEqual([plugin]);

			await stopPlugin('acme', plugin);

			expect(closed).toHaveBeenCalled();
			expect(pluginWorkers.size).toBe(0);
			expect(() => process.kill(pid, 0)).toThrow('ESRCH');
		} finally {
			await client.close();
			rmSync(plugin, { recursive: true, force: true });
		}
	}, 10_000);

	it('forgets a server that could not be started', async () => {
		await expect(connect('fixture', { type: 'stdio', command: path.resolve('tests/fixtures/no-such-program') })).rejects.toThrow();

		expect(pluginWorkers.size).toBe(0);
	});
});
