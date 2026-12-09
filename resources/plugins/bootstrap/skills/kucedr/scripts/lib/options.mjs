import { parseArgs } from 'node:util';

// The script's flags and positional arguments. --help prints the usage; a flag the script does not
// know ends it with the reason and the usage.
export function options(usage, flags) {
	try {
		const parsed = parseArgs({ allowPositionals: true, options: { ...flags, help: { type: 'boolean' } } });
		if (!parsed.values.help) return parsed;
		console.log(usage);
	} catch (error) {
		console.error(`${error.message}\n\n${usage}`);
		process.exit(2);
	}
	process.exit(0);
}
