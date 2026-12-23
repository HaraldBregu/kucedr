import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { McpServerInfo } from '../../shared/mcp_types';
import { parseLocalMcpServer } from './mcp_local_parse';
import { phrase } from '../phrase';

export function readLocalMcpServer(directory: string): McpServerInfo {
	const manifestPath = path.join(directory, 'mcp.json');
	let value: unknown;
	try {
		value = JSON.parse(readFileSync(manifestPath, 'utf8'));
	} catch (error) {
		throw new Error(
			error instanceof SyntaxError
				? phrase('mcpNotJson')
				: phrase('mcpUnreadable'),
			{ cause: error }
		);
	}
	return parseLocalMcpServer(value, directory, path.basename(directory), 'mcp.json');
}
