// ponytail: semver precedence without the semver package; build metadata is ignored
export function compareVersions(left: string, right: string): number {
	const parse = (version: string): { core: number[]; pre: string[] } => {
		const plain = version.split('+')[0];
		const dash = plain.indexOf('-');
		return {
			core: (dash < 0 ? plain : plain.slice(0, dash)).split('.').map(Number),
			pre: dash < 0 ? [] : plain.slice(dash + 1).split('.'),
		};
	};
	const [a, b] = [parse(left), parse(right)];
	for (let index = 0; index < 3; index++) {
		if (a.core[index] !== b.core[index]) return a.core[index] - b.core[index];
	}
	if (!a.pre.length || !b.pre.length) return b.pre.length - a.pre.length;
	const numeric = /^\d+$/;
	for (let index = 0; index < Math.max(a.pre.length, b.pre.length); index++) {
		const [x, y] = [a.pre[index], b.pre[index]];
		if (x === y) continue;
		if (x === undefined) return -1;
		if (y === undefined) return 1;
		if (numeric.test(x) && numeric.test(y)) return Number(x) - Number(y);
		if (numeric.test(x)) return -1;
		if (numeric.test(y)) return 1;
		return x < y ? -1 : 1;
	}
	return 0;
}
