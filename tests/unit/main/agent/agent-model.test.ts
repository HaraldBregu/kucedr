import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kucedr-agent-model-')));
process.env.KUCEDR_E2E_DATA_ROOT = root;
const mockProviders = new Set(['openai', 'anthropic', 'custom']);
jest.mock('../../../../src/main/settings_store', () => ({
	...jest.requireActual('../../../../src/main/settings_store'),
	getResolvedProvider: (id: string) => (mockProviders.has(id) ? { id } : undefined),
}));

import {
	addPermissionRule,
	clearModelOverride,
	getHarness,
	getModelId,
	getModelOptions,
	getPermissions,
	getProviderId,
	getSubagentModel,
	isModelOverridden,
	resetPermissions,
	setDefaultModel,
	setHarness,
	setModelId,
	setModelOptions,
	setPermissions,
	setSubagentModel,
} from '../../../../src/main/agent/agent_store';
import { resolvePermission } from '../../../../src/main/agent/permissions/resolve_permission';
import { withinWorkspace } from '../../../../src/main/workspaces/within';
import { writeWorkspaces } from '../../../../src/main/workspaces/write';

let shop: string;
let studio: string;
const inShop = <T>(run: () => T): T => withinWorkspace(shop, run);
const model = (): unknown[] => [getProviderId(), getModelId(), getHarness()?.id];

beforeEach(() => {
	mockProviders.add('anthropic');
	[shop, studio] = [randomUUID(), randomUUID()];
	for (const id of [shop, studio]) fs.mkdirSync(path.join(root, id), { recursive: true });
	writeWorkspaces([shop, studio].map((id) => ({ id, name: id, folder: path.join(root, id) })));
	setDefaultModel({ providerId: 'openai', modelId: 'gpt-5' });
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

it('answers on the coding agent until a model is picked, which goes on as it was set', () => {
	setModelOptions({ effort: 'high' });
	setHarness({ id: 'claude', modelId: 'opus' });
	expect(getHarness()).toEqual({ id: 'claude', modelId: 'opus' });
	expect(getModelId()).toBe('gpt-5');
	setDefaultModel({ providerId: 'openai', modelId: 'gpt-5' });
	expect(model()).toEqual(['openai', 'gpt-5', undefined]);
	expect(getModelOptions()).toEqual({ effort: 'high' });
});

it('drops the options of a model with it, so they do not go to another', () => {
	setModelOptions({ effort: 'high' });
	setDefaultModel({ providerId: 'openai', modelId: 'gpt-5-mini' });
	expect(getModelOptions()).toEqual({});
	setModelOptions({ effort: 'low' });
	setModelId('gpt-5-nano');
	expect(getModelOptions()).toEqual({});
});

it('gives a workspace a model and a coding agent of its own, and the others theirs', () => {
	expect(inShop(model)).toEqual(['openai', 'gpt-5', undefined]);
	inShop(() => setDefaultModel({ providerId: 'anthropic', modelId: 'claude-opus' }));
	setDefaultModel({ providerId: 'openai', modelId: 'gpt-5-mini' });
	expect(inShop(model)).toEqual(['anthropic', 'claude-opus', undefined]);
	expect(withinWorkspace(studio, model)).toEqual(['openai', 'gpt-5-mini', undefined]);

	setHarness({ id: 'codex' });
	expect(inShop(model)).toEqual(['anthropic', 'claude-opus', undefined]);
	expect(withinWorkspace(studio, model)).toEqual(['openai', 'gpt-5-mini', 'codex']);

	inShop(() => setHarness({ id: 'claude' }));
	expect(inShop(model)).toEqual(['anthropic', 'claude-opus', 'claude']);
	expect(model()).toEqual(['openai', 'gpt-5-mini', 'codex']);

	expect(inShop(isModelOverridden)).toBe(true);
	inShop(clearModelOverride);
	expect(inShop(isModelOverridden)).toBe(false);
	expect(inShop(model)).toEqual(['openai', 'gpt-5-mini', 'codex']);
});

it('leaves a workspace on the coding agent of the default when only the options of its model change', () => {
	setHarness({ id: 'codex' });
	inShop(() => setModelOptions({ effort: 'high' }));
	expect(inShop(model)).toEqual(['openai', 'gpt-5', 'codex']);
	expect(inShop(getModelOptions)).toEqual({ effort: 'high' });
	expect(getModelOptions()).toEqual({});
});

it('goes back to the common model where the provider of a workspace is gone', () => {
	inShop(() => setDefaultModel({ providerId: 'anthropic', modelId: 'claude-opus' }));
	mockProviders.delete('anthropic');
	expect(inShop(model)).toEqual(['openai', 'gpt-5', undefined]);
});

it('has a model for subagents only when both halves are set', () => {
	expect(getSubagentModel()).toBeUndefined();
	setSubagentModel({ providerId: ' openai ', modelId: ' gpt-5-nano ', options: {} });
	expect(getSubagentModel()).toEqual({ providerId: 'openai', modelId: 'gpt-5-nano', options: {} });
	setSubagentModel({ providerId: 'openai', modelId: '', options: {} });
	expect(getSubagentModel()).toBeUndefined();
});

describe('the places a workspace may use', () => {
	const outside = path.join(root, 'outside');
	const file = path.join(outside, 'a.txt');
	const mode = (): string => resolvePermission({ access: { read: [file] }, permissions: getPermissions(), interactive: true }).mode;

	beforeEach(() => fs.mkdirSync(outside, { recursive: true }));

	it('are its own: one allowed there asks in every other', () => {
		inShop(() => addPermissionRule('read', 'allow', { root: outside, recursive: true }));
		expect(inShop(mode)).toBe('allow');
		expect(withinWorkspace(studio, mode)).toBe('ask');
		expect(mode()).toBe('ask');
	});

	it('are only its folder when what was saved is damaged', () => {
		inShop(() => addPermissionRule('read', 'allow', { root: outside, recursive: true }));
		const saved = path.join(root, 'settings', `permissions-${shop}.json`);
		expect(fs.existsSync(saved)).toBe(true);
		fs.writeFileSync(saved, '{"read":{"allow":[');
		expect(inShop(mode)).toBe('ask');
		expect(inShop(getPermissions).read).toEqual({ allow: [{ root: path.join(root, shop), recursive: true }], deny: [] });
	});

	it('keep a folder the user blocked blocked when it is excluded, the rules are saved and it is no longer excluded, until they are reset', () => {
		const secret = path.join(root, shop, 'secret');
		const rule = { root: secret, recursive: true };
		const exclude = (...excluded: string[]): void => writeWorkspaces([{ id: shop, name: shop, folder: path.join(root, shop), excluded }]);
		inShop(() => {
			addPermissionRule('read', 'deny', rule);
			exclude('secret');
			const shown = getPermissions();
			setPermissions({ ...shown, read: { ...shown.read, deny: shown.read.deny.filter(({ root: denied }) => denied !== secret) } });
			exclude();
			expect(getPermissions().read.deny).toEqual([rule]);

			exclude('secret');
			resetPermissions();
			exclude();
			expect(getPermissions().read.deny).toEqual([]);
		});
	});

	it('keep a blocked place inside an allowed one blocked when they are saved again', () => {
		inShop(() => {
			addPermissionRule('read', 'allow', { root: outside, recursive: true });
			addPermissionRule('read', 'deny', { root: file, recursive: false });
			setPermissions(getPermissions());
		});
		expect(inShop(mode)).toBe('deny');
		expect(inShop(getPermissions).read.allow.filter((rule) => rule.root === path.join(root, shop))).toHaveLength(1);
	});
});
