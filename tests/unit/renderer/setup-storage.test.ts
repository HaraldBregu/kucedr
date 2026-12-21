import { SETUP_STEPS } from '../../../src/renderer/src/pages/start/setupConstants';

it('sets up plugins, model providers, then chat', () => {
	expect(SETUP_STEPS).toEqual(['extras', 'modelProvider', 'chat']);
});
