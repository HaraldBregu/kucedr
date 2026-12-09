const KINDS = [
	['Added', /^(feat(\([^)]*\))?!?:|(add|create|introduce|implement|support)\b)/i],
	['Fixed', /^(fix(\([^)]*\))?!?:|(fix|repair|correct|resolve)\b)/i],
	['Removed', /^(remove|delete|drop)\b/i],
	['Security', /^(harden|secure)\b/i],
];
const ORDER = ['Added', 'Changed', 'Fixed', 'Removed', 'Security'];

// Commits sorted into changelog sections by how their subject starts: an imperative verb ("Add",
// "Fix", "Remove") or a conventional prefix ("feat:", "fix:"). Anything else is a change.
export function sections(items) {
	const found = new Map(ORDER.map((name) => [name, []]));
	for (const item of items) {
		const [name] = KINDS.find(([, pattern]) => pattern.test(item.subject)) ?? ['Changed'];
		found.get(name).push({ ...item, subject: item.subject.replace(/^[a-z]+(\([^)]*\))?!?:\s*/, '') });
	}
	return [...found].filter(([, entries]) => entries.length > 0);
}
