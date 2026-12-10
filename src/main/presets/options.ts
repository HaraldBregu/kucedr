import type { PresetOption } from '../../shared/presets';
import { getMcpServersState } from '../mcp/mcp_store_state';
import { MCP_PREFIX, SETTING_IDS } from './switch';

export function listPresetOptions(): PresetOption[] {
	return [
		...SETTING_IDS.map((id) => ({ id })),
		...getMcpServersState().map((record) => ({
			id: `${MCP_PREFIX}${record.id}`,
			name: record.name ?? record.id,
		})),
	];
}
