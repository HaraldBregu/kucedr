import type { Config } from '../types';
import { addClockPrompt } from './clock';
import { addFilesystemPrompt } from './system_add_filesystem_prompt';

export async function buildRunContext(
	config: Config,
	clock = true,
	knowledge = '',
	work = ''
): Promise<string> {
	let prompt =
		'# Run context\nThe application attached this context at the start of the run. It is not written by the user.';
	prompt = await addFilesystemPrompt(config, prompt);
	if (clock) prompt = addClockPrompt(prompt);
	if (knowledge) prompt += `\n\n${knowledge}`;
	if (work) prompt += `\n\n${work}`;
	return prompt;
}
