import { terminalPrograms, type TerminalProgram } from '@shared/terminal';

// The coding agent a command line starts, if any, with the variables and the folder before its name left out.
export function agent(command: string): TerminalProgram | undefined {
	const name = /^(?:\w+=\S*\s+)*(?:\S*[\\/])?([\w-]+)/.exec(command)?.[1];
	return terminalPrograms.find((program) => program === name);
}
