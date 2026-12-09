import { getMcpServers } from '../mcp';
import { listModes } from '../agent/modes/list';

export const references = {
	mcp: (id: string): boolean => Object.hasOwn(getMcpServers(), id),
	mode: (id: string): boolean => listModes().some((mode) => mode.id === id),
};
