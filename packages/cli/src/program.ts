import { Command } from 'commander';
import type { CliDependencies } from './types.js';

export function createProgram(dependencies: CliDependencies): Command {
	const program = new Command();
	program
		.name('kucedr')
		.description('Launch Kucedr and manage its plugins')
		.version('0.1.0')
		.action(async () => {
			await dependencies.launch();
		});

	program
		.command('app')
		.description('Launch the Kucedr desktop app')
		.action(async () => {
			await dependencies.launch();
		});

	program
		.command('install')
		.alias('/install')
		.description('Install a Kucedr plugin from npm or a local directory')
		.argument('<package>', 'npm package spec or local directory')
		.option('-f, --force', 'replace an installed plugin with the same id')
		.option('--data-dir <path>', 'override the Kucedr user-data directory')
		.action(async (spec: string, options: { dataDir?: string; force?: boolean }) => {
			const result = await dependencies.install(spec, options);
			process.stdout.write(
				`Installed ${result.name} ${result.version} at ${result.destination}\n` +
					'Restart Kucedr to activate the plugin.\n'
			);
		});

	program
		.command('verify')
		.description('Check a Kucedr evidence bundle: every hash and the case log chain')
		.argument('<bundle>', 'the exported evidence folder')
		.action((bundle: string) => {
			const result = dependencies.verify(bundle);
			process.stdout.write(
				result.ok
					? `Checked: ${result.files} files match manifest.json, every capture matches the hash the case log recorded for it, and the log's ${result.logEntries} entries chain together. ${
							result.stampedThrough
								? `A trusted timestamp fixes entries 1 to ${result.stampedThrough} in time.`
								: 'No trusted timestamp covers the log.'
						}\n`
					: `Does not match:\n${result.problems.map((problem) => `- ${problem}`).join('\n')}\n`
			);
			if (!result.ok) process.exitCode = 1;
		});

	program
		.command('tui')
		.description('Open the interactive Kucedr terminal interface')
		.action(async () => {
			await dependencies.tui();
		});

	return program;
}
