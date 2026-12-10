import { getMcpServersState, setMcpServersState } from '../mcp/mcp_store_state';
import type { McpRecord } from '../mcp/mcp_types';
import type { PresetSwitch } from './switch';

function configured(record: McpRecord): boolean {
	if (record.type === 'http') return record.url.trim() !== '';
	return (
		record.command.trim() !== '' && Object.values(record.env ?? {}).every((value) => value !== '')
	);
}

export function mcpSwitch(serverId: string): PresetSwitch | undefined {
	const find = (): McpRecord | undefined =>
		getMcpServersState().find((record) => record.id === serverId);
	if (!find()) return undefined;
	return {
		get: () => find()?.enabled !== false,
		set: (value) =>
			setMcpServersState(
				getMcpServersState().map((record) =>
					record.id === serverId ? { ...record, enabled: value === true } : record
				)
			),
		ready: (enabled) => {
			if (!enabled) return true;
			const record = find();
			return record !== undefined && configured(record);
		},
	};
}
