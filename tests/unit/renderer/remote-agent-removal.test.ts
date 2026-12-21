import { SETTINGS_NAVIGATION } from '../../../src/renderer/src/pages/settings/navigation';

it('does not list remote agent settings', () => {
	expect(SETTINGS_NAVIGATION.some(({ path }) => path === '/settings/remote-agent')).toBe(false);
});
