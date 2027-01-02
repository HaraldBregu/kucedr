const BLANK = '\u2800';

// A message the app gives a bot's program, as it was written. Only one that a program could read as an option, a subcommand, a file to
// attach or a command gets a blank in front, one that no program trims or drops, as some do a space or a zero-width character.
export function handed(text: string): string {
	const words = text.trim();
	const file = /^.*\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(words);
	return /^[\p{L}\p{N}]/u.test(text) && /\s/.test(words) && !file ? text : `${BLANK}${text}`;
}

// Such a message as it was written, without that blank.
export function unhanded(text: string): string {
	return text.startsWith(BLANK) ? text.slice(1) : text;
}
