const invoke = jest.fn().mockResolvedValue({ success: true, data: { text: 'reply' } });

jest.mock('electron', () => ({ ipcRenderer: { invoke, on: jest.fn(), removeListener: jest.fn() } }));

import { agent } from '../../../../src/preload/agent';
import { AgentChannels } from '../../../../src/shared/ipc_channels_definitions';

it('hands on which bot a message is for, so that no other agent answers it', async () => {
	await agent.send('For Ada only', { sessionId: 'chat', bot: ' ada ' });
	expect(invoke).toHaveBeenCalledWith(AgentChannels.send, 'For Ada only', expect.objectContaining({ sessionId: 'chat', bot: 'ada' }));
});
