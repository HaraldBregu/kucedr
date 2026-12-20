// The files each workspace's browser folder keeps; library and passwords keep a .bak copy beside them.
export const BROWSER_FILES = {
	history: 'history.json',
	tabs: 'tabs.json',
	library: 'library.json',
	forms: 'forms.json',
	passwords: 'passwords.json',
	addresses: 'addresses.json',
} as const;
