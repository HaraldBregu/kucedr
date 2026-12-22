const TASK = 'The task handed to you:\n';
const REPORT = 'What you waited for:\n';

const fixed = (text: string): string | undefined => [TASK, REPORT].find((line) => text.startsWith(line));

// A message the app gives a bot's program, behind a fixed first line, so no program reads it as an option, a subcommand, a file
// to attach or a command. report: it is what came of work the bot handed on, not a task.
export function handed(text: string, report = false): string {
	return fixed(text) ? text : `${report ? REPORT : TASK}${text}`;
}

// Such a message as it was given, without that line.
export function unhanded(text: string): string {
	return text.slice(fixed(text)?.length ?? 0);
}
