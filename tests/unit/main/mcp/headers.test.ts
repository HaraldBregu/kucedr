import { mcpHeaders } from '../../../../src/main/mcp/headers';

const service = {
	headers: { 'X-Region': '{region}', 'X-Project': 'projects/{project}' },
	settings: { inputSchema: { type: 'object', properties: { region: { type: 'string', default: 'eu' }, project: { type: 'string' } } } },
} as never;

it('fills the headers of a server from its settings and their defaults', () => {
	expect(mcpHeaders(service, { project: 'one' })).toEqual({ 'X-Region': 'eu', 'X-Project': 'projects/one' });
	expect(mcpHeaders(service, { region: 'us', project: 'one' })).toEqual({ 'X-Region': 'us', 'X-Project': 'projects/one' });
});

it('sends no half-filled headers', () => {
	expect(mcpHeaders(service)).toBeUndefined();
	expect(mcpHeaders({} as never, { project: 'one' })).toBeUndefined();
});
