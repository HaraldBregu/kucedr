import {
	waitForToolPermission,
	respondToolPermission,
	rejectPendingToolPermissions,
	type PendingToolApproval,
} from '../../../../../src/main/agent/permissions/permissions_pending';

const approval = (approvalId: string): PendingToolApproval => ({
	approvalId,
	runId: 'run-1',
	origin: 'main',
	toolName: 'inspect',
	inputFingerprint: 'fingerprint',
	expiresAtMs: Date.now() + 10_000,
});

describe('tool permission pending registry', () => {
	afterEach(() => rejectPendingToolPermissions());

	it('resolves a waiter with the delivered decision', async () => {
		const promise = waitForToolPermission(approval('call-1'));
		expect(respondToolPermission('call-1', 'approve')).toBe(true);
		await expect(promise).resolves.toBe('approve');
	});

	it('returns false when responding to an unknown call', () => {
		expect(respondToolPermission('missing', 'approve')).toBe(false);
	});

	it('does not resolve the same call twice', async () => {
		const promise = waitForToolPermission(approval('call-2'));
		respondToolPermission('call-2', 'reject');
		await promise;
		expect(respondToolPermission('call-2', 'approve')).toBe(false);
	});

	it('rejects all pending waiters', async () => {
		const a = waitForToolPermission(approval('a'));
		const b = waitForToolPermission(approval('b'));
		rejectPendingToolPermissions();
		await expect(a).resolves.toBe('reject');
		await expect(b).resolves.toBe('reject');
		expect(respondToolPermission('a', 'approve')).toBe(false);
	});

	it('accepts a response only from the originating window with the exact approval scope', async () => {
		const request = { ...approval('window-bound'), windowId: 41 };
		const promise = waitForToolPermission(request);
		const scope = {
			approvalId: request.approvalId,
			runId: request.runId,
			origin: request.origin,
			toolName: request.toolName,
			inputFingerprint: request.inputFingerprint,
		};

		expect(respondToolPermission(scope, 'approve', 42)).toBe(false);
		expect(respondToolPermission({ ...scope, runId: 'other-run' }, 'approve', 41)).toBe(false);
		expect(respondToolPermission({ ...scope, toolName: 'bash' }, 'approve', 41)).toBe(false);
		expect(respondToolPermission({ ...scope, inputFingerprint: 'other' }, 'approve', 41)).toBe(false);
		expect(respondToolPermission(request.approvalId, 'approve', 41)).toBe(false);
		expect(respondToolPermission(scope, 'approve', 41)).toBe(true);
		await expect(promise).resolves.toBe('approve');
	});

	it('takes no answer once the time for it is over', async () => {
		const request = approval('late');
		const promise = waitForToolPermission(request);
		const now = jest.spyOn(Date, 'now').mockReturnValue(request.expiresAtMs);
		expect(respondToolPermission('late', 'approve')).toBe(false);
		now.mockRestore();
		rejectPendingToolPermissions();
		await expect(promise).resolves.toBe('reject');
	});

	it('removes only the waiter whose run signal is aborted', async () => {
		const controller = new AbortController();
		const cancelled = waitForToolPermission(approval('cancelled'), controller.signal);
		const otherRequest = { ...approval('other'), runId: 'run-2' };
		const other = waitForToolPermission(otherRequest);
		controller.abort();

		await expect(cancelled).resolves.toBe('reject');
		expect(respondToolPermission('cancelled', 'approve')).toBe(false);
		expect(respondToolPermission('other', 'approve')).toBe(true);
		await expect(other).resolves.toBe('approve');
	});

	it('settles when cancellation occurs while the abort listener is being registered', async () => {
		let aborted = false;
		const signal = {
			get aborted() {
				return aborted;
			},
			addEventListener: jest.fn(() => {
				aborted = true;
			}),
			removeEventListener: jest.fn(),
		} as unknown as AbortSignal;

		await expect(waitForToolPermission(approval('registration-race'), signal)).resolves.toBe(
			'reject'
		);
		expect(respondToolPermission('registration-race', 'approve')).toBe(false);
	});

	it('rejects pending approvals for only the requested run', async () => {
		const selected = waitForToolPermission(approval('selected'));
		const other = waitForToolPermission({ ...approval('other-run'), runId: 'run-2' });
		rejectPendingToolPermissions('run-1');

		await expect(selected).resolves.toBe('reject');
		expect(respondToolPermission('other-run', 'approve')).toBe(true);
		await expect(other).resolves.toBe('approve');
	});
});
