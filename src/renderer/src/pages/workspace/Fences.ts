// The lines of each fenced code block that the Text view writes back as it is.
export function codeLines(lines: readonly string[]): boolean[] {
	const code = lines.map(() => false);
	for (let start = 0; start < lines.length; start += 1) {
		const [, place, fence] = /^([ \t>*+\d.)-]*)(`{3,})[^`]*$/.exec(lines[start]) ?? [];
		if (!fence) continue;
		const inside = place.includes('>') ? /^[ \t]*>/ : place ? /^(?:[ \t]|$)/ : /^/;
		const closes = new RegExp(`^${place ? '[ \\t>]*' : ' {0,3}'}${fence}\`*[ \\t]*$`);
		let end = start + 1;
		while (end < lines.length && inside.test(lines[end]) && !closes.test(lines[end])) end += 1;
		if (end === lines.length ? place : !inside.test(lines[end])) continue;
		const shorter = new RegExp(`^[ \\t>]*${fence.slice(1)}[ \\t]*$`);
		if (fence.length > 3 && !lines.slice(start + 1, end).some((line) => shorter.test(line))) continue;
		// In a list the editor turns the tabs of the code into spaces.
		if (/[^> ]|^ | {2}/.test(place) && lines.slice(start, end).some((line) => line.includes('\t'))) continue;
		code.fill(true, start, end + 1);
		start = end;
	}
	return code;
}
