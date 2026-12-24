import { SETUP_STEPS } from '../../../src/renderer/src/pages/start/setupConstants';

it('sets up plugins, model providers, chat, then permissions', () => {
	expect(SETUP_STEPS).toEqual(['extras', 'modelProvider', 'chat', 'permissions']);
});
