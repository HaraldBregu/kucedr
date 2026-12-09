import {
	settleSpokenPermission,
	waitForToolPermission,
} from '../../../../src/main/agent/permissions';

const request = (approvalId: string, spoken: boolean, expiresAtMs = Date.now() + 60_000) => ({
	approvalId,
	runId: 'voice-1:response-1',
	toolName: 'write',
	inputFingerprint: 'fingerprint',
	expiresAtMs,
	...(spoken ? { spoken } : {}),
});

it('resolves only a pending spoken request of the same session with the right id', async () => {
	const waiting = waitForToolPermission(request('a1', true));
	expect(settleSpokenPermission('other', 'voice-1', 'approve')).toBe(false);
	expect(settleSpokenPermission('a1', 'voice-2', 'approve')).toBe(false);
	expect(settleSpokenPermission('a1', 'voice-1', 'approve')).toBe(true);
	await expect(waiting).resolves.toBe('approve');
	expect(settleSpokenPermission('a1', 'voice-1', 'approve')).toBe(false);
});

it('never resolves a request that was not marked for a spoken answer', async () => {
	const waiting = waitForToolPermission(request('a2', false));
	expect(settleSpokenPermission('a2', 'voice-1', 'approve')).toBe(false);
	expect(settleSpokenPermission('a2', 'voice-1', 'reject')).toBe(false);
	const { rejectPendingToolPermissions } = await import('../../../../src/main/agent/permissions');
	rejectPendingToolPermissions('voice-1:response-1');
	await expect(waiting).resolves.toBe('reject');
});

it('can decline a spoken request', async () => {
	const waiting = waitForToolPermission(request('a3', true));
	expect(settleSpokenPermission('a3', 'voice-1', 'reject')).toBe(true);
	await expect(waiting).resolves.toBe('reject');
});
