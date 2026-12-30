import * as electron from 'electron';
import { CloudService } from '../../../../src/main/cloud/data';
import { CloudIpc } from '../../../../src/main/ipc/cloud';
import { CloudChannels } from '../../../../src/shared/ipc_channels_definitions';
import { apps, renderer, windows } from './renderer';

const id = 'aaaaaaaa-1111-4111-8111-111111111111';
const chat = 'bbbbbbbb-1111-4111-8111-111111111111';
const repository = {
	upsertSession: jest.fn(),
	upsertMessage: jest.fn(),
	uploadFile: jest.fn(),
	downloadFile: jest.fn(),
	deleteFile: jest.fn(),
	deleteSession: jest.fn(),
	unwatchSession: jest.fn(),
	watchSession: jest.fn(),
};
let user: string | undefined;
const call = (channel: string, ...args: unknown[]): Promise<unknown> => renderer(electron)(channel, ...args);
const message = { id, sessionId: chat, ordinal: 0, role: 'user', content: 'Hello' };
const file = { id, sessionId: chat, fileName: ' plan.pdf ', mimeType: 'application/pdf', data: new ArrayBuffer(4) };

beforeEach(() => {
	jest.spyOn(console, 'error').mockImplementation(() => undefined);
	user = 'owner';
	const auth = { getAccessToken: () => null, getSignedInUserId: () => user, onSessionChanged: () => () => undefined };
	new CloudIpc().register({ cloud: new CloudService(auth, repository as never), windows, apps }, null as never);
});

it('saves chats, messages and files as those of the signed-in user, without anything added', async () => {
	await call(CloudChannels.upsertSession, { id: chat, title: ' Plans ', owner_id: 'somebody' });
	await call(CloudChannels.upsertMessage, { ...message, ownerId: 'somebody' });
	await call(CloudChannels.uploadFile, { ...file, objectPath: 'somebody/a' });

	expect(repository.upsertSession).toHaveBeenCalledWith('owner', { id: chat, title: 'Plans' });
	expect(repository.upsertMessage).toHaveBeenCalledWith('owner', message);
	expect(repository.uploadFile).toHaveBeenCalledWith('owner', { ...file, fileName: 'plan.pdf' });
});

it('sends nothing while nobody is signed in', async () => {
	user = undefined;
	for (const [channel, value] of [
		[CloudChannels.upsertSession, { id: chat, title: 'Plans' }],
		[CloudChannels.upsertMessage, message],
		[CloudChannels.uploadFile, file],
		[CloudChannels.downloadFile, id],
		[CloudChannels.deleteFile, id],
		[CloudChannels.deleteSession, chat],
		[CloudChannels.watchSession, chat],
	] as const)
		await expect(call(channel, value)).rejects.toThrow();
	for (const asked of Object.values(repository)) expect(asked).not.toHaveBeenCalled();
});

it.each([
	[CloudChannels.upsertSession, { id: '../other', title: 'Plans' }],
	[CloudChannels.upsertSession, { id: chat, title: ' ' }],
	[CloudChannels.upsertSession, { id: chat, title: 'a'.repeat(201) }],
	[CloudChannels.upsertMessage, { ...message, role: 'tool' }],
	[CloudChannels.upsertMessage, { ...message, ordinal: -1 }],
	[CloudChannels.upsertMessage, { ...message, ordinal: 1.5 }],
	[CloudChannels.upsertMessage, { ...message, content: 'a'.repeat(10_000_001) }],
	[CloudChannels.uploadFile, { ...file, data: 'text' }],
	[CloudChannels.uploadFile, { ...file, data: new ArrayBuffer(50 * 1024 * 1024 + 1) }],
	[CloudChannels.uploadFile, { ...file, sessionId: 'owner/../other' }],
	[CloudChannels.downloadFile, '../other/file'],
	[CloudChannels.deleteFile, { id }],
	[CloudChannels.deleteSession, undefined],
	[CloudChannels.watchSession, 'chat:*'],
])('refuses a wrong value on %s', async (channel, value) => {
	await expect(call(channel, value)).rejects.toThrow();
	for (const asked of Object.values(repository)) expect(asked).not.toHaveBeenCalled();
});

it('stops watching a chat it deleted', async () => {
	await call(CloudChannels.deleteSession, chat);
	expect(repository.deleteSession).toHaveBeenCalledWith(chat);
	expect(repository.unwatchSession).toHaveBeenCalledWith(chat);
});
