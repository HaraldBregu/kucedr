// The first message of work handed to a bot, behind a fixed first line, so no program reads the task as an option, a
// subcommand, a file to attach or a command.
export function handed(task: string): string {
	return `The task handed to you:\n${task}`;
}
