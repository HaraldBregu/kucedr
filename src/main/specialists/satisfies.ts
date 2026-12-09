import { compareVersions } from '../plugins/plugins_version_compare';

const pad = (version: string): string => {
	const [core, ...pre] = version.split('-');
	return [[...core.split('.'), '0', '0'].slice(0, 3).join('.'), ...pre].join('-');
};

export function satisfies(version: string, range: string): boolean {
	if (!/^\d+(\.\d+){0,2}(-[0-9A-Za-z.-]+)?$/.test(version)) return false;
	return range
		.trim()
		.split(/\s+/)
		.every((token) => {
			if (token === '*') return true;
			const operator = /^(\^|~|>=|<=|>|<|=)?/.exec(token)![0];
			const wanted = token.slice(operator.length);
			const order = compareVersions(pad(version), pad(wanted));
			if (operator === '>=') return order >= 0;
			if (operator === '<=') return order <= 0;
			if (operator === '>') return order > 0;
			if (operator === '<') return order < 0;
			if (operator !== '^' && operator !== '~') return order === 0;
			const parts = wanted.split('.').map(Number);
			const leading = parts.findIndex((part) => part > 0);
			const index =
				operator === '~'
					? Math.min(1, parts.length - 1)
					: leading < 0
						? parts.length - 1
						: leading;
			const below = pad([...parts.slice(0, index), parts[index] + 1].join('.'));
			return order >= 0 && compareVersions(pad(version), below) < 0;
		});
}
