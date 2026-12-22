import { terminalPrograms, type TerminalProgram } from '@shared/terminal';
import { named } from './named';

// The coding agent a command line starts, if any.
export function agent(command: string): TerminalProgram | undefined {
	const name = named(command);
	return terminalPrograms.find((program) => program === name);
}
