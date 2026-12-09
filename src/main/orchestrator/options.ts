import type { PresetOption } from '../../shared/orchestrator';
import { getMcpServersState } from '../mcp/mcp_store_state';
import { PRESETS } from './builtin';
import { MCP_PREFIX } from './switch';

export function listPresetOptions(): PresetOption[] {
	const settings = [...new Set(PRESETS.flatMap((preset) => Object.keys(preset.switches)))];
	return [
		...settings.map((id) => ({ id })),
		...getMcpServersState().map((record) => ({
			id: `${MCP_PREFIX}${record.id}`,
			name: record.name ?? record.id,
		})),
	];
}
