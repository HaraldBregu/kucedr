import type { RunParts } from '../agent/runner/parts';
import { channelRecord } from './record';

/** What a channel's chat runs with. The skill tool goes when no skill is picked. */
export function channelPicks(id: string): Pick<RunParts, 'without' | 'skills' | 'mcp'> {
	const { without = [], skills, mcp } = channelRecord(id);
	const off = skills?.length === 0 ? [...without, 'skill'] : without;
	return { ...(off.length ? { without: off } : {}), ...(skills ? { skills } : {}), ...(mcp ? { mcp } : {}) };
}
