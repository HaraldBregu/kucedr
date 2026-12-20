export const platform: 'mac' | 'win' | 'linux' = navigator.platform.startsWith('Mac')
	? 'mac'
	: navigator.platform.startsWith('Win')
		? 'win'
		: 'linux';

export const IS_MAC = platform === 'mac';
