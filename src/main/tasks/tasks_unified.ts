const CONTEXT = 3;

export function unified(name: string, before: string, after: string, added: boolean): string {
	const old = added ? [] : before.split('\n');
	const next = after.split('\n');
	let start = 0;
	while (start < old.length && start < next.length && old[start] === next[start]) start += 1;
	let end = 0;
	while (
		end < old.length - start &&
		end < next.length - start &&
		old[old.length - 1 - end] === next[next.length - 1 - end]
	)
		end += 1;
	const from = Math.max(0, start - CONTEXT);
	const leading = old.slice(from, start);
	const trailing = old.slice(old.length - end, old.length - end + CONTEXT);
	const removed = old.slice(start, old.length - end);
	const inserted = next.slice(start, next.length - end);
	const lines = [
		...leading.map((line) => ` ${line}`),
		...removed.map((line) => `-${line}`),
		...inserted.map((line) => `+${line}`),
		...trailing.map((line) => ` ${line}`),
	];
	const oldCount = leading.length + removed.length + trailing.length;
	const newCount = leading.length + inserted.length + trailing.length;
	return [
		`--- ${added ? '/dev/null' : `a/${name}`}`,
		`+++ b/${name}`,
		`@@ -${oldCount === 0 ? 0 : from + 1},${oldCount} +${newCount === 0 ? 0 : from + 1},${newCount} @@`,
		...lines,
	].join('\n');
}
