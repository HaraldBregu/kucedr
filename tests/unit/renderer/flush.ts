import { act } from '@testing-library/react';

export const flush = (): Promise<void> =>
	act(async () => {
		for (let turn = 0; turn < 5; turn += 1) await new Promise((done) => setTimeout(done, 0));
	});
