import { builtinCapability } from '../../../../../src/main/agent/execution/capability';

it.each([
	['use_web_browser', { action: 'sign_in' }, ['external']],
	['use_web_browser', { action: 'open', route: 'tor' }, ['external']],
	['application', { action: 'record_start' }, ['sensor', 'write']],
	['plugin_tool', { action: 'install' }, ['external', 'write', 'persistence']],
	['plugin_tool', { action: 'uninstall' }, ['write', 'persistence']],
	['profile', { action: 'write' }, ['write', 'persistence']],
	['task', { action: 'run' }, ['execute']],
	['task', { action: 'delete' }, ['write', 'persistence']],
	['bot', { action: 'type', text: '!rm -rf .' }, ['execute']],
	['bot', { action: 'send', name: '0f8fad5b-d9cb-469f-a165-70867728950e' }, ['external']],
])('asks the user before each %s with %j', (id, input, effects) => {
	expect(builtinCapability(id, input)).toMatchObject({ effects, approval: true });
});

it.each([
	['use_web_browser', { action: 'act', kind: 'evaluate' }, ['execute']],
	['use_web_browser', { action: 'act', kind: 'click' }, ['external']],
	['use_web_browser', { action: 'snapshot' }, ['read']],
	['channels', { action: 'send' }, ['external']],
	['channels', { action: 'list' }, ['read']],
	['media', { action: 'image' }, ['paid', 'write']],
	['process', { action: 'send-keys' }, ['execute']],
	['process', { action: 'poll' }, ['read']],
	['memory', { action: 'search' }, ['read']],
	['memory', {}, ['write', 'persistence']],
])('takes %s with %j for what it does', (id, input, effects) => {
	expect(builtinCapability(id, input)?.effects).toEqual(effects);
	expect(builtinCapability(id, input)?.approval).toBeFalsy();
});
