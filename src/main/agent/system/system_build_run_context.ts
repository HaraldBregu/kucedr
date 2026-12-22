import type { Config } from '../types';
import { addFilesystemPrompt } from './system_add_filesystem_prompt';

export async function buildRunContext(
	config: Config,
	date = true,
	knowledge = '',
	work = ''
): Promise<string> {
	let prompt = '# Run context\nThe application took this at the start of the run.';
	prompt = await addFilesystemPrompt(config, prompt);
	if (date)
		prompt += `\n\n## Current date\n- ${new Date().toLocaleDateString('en-US', { dateStyle: 'full' })}, in the time zone of this computer (${Intl.DateTimeFormat().resolvedOptions().timeZone}).\n- Interpret "now", "today", calendar dates, deadlines, and schedules in the timezone from the USER profile, or in this computer's when the profile has none. When the time of day matters, read the clock with a tool first; never guess it.`;
	if (knowledge) prompt += `\n\n${knowledge}`;
	if (work) prompt += `\n\n${work}`;
	return prompt;
}
