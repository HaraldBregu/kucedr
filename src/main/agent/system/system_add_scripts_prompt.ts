import path from 'node:path';
import type { PluginScript } from '../../plugins';

export function addScriptsPrompt(prompt: string, scripts: readonly PluginScript[]): string {
	if (scripts.length === 0) return prompt;
	prompt += '\n\n# Scripts';
	prompt +=
		"\n\nScripts render a visual result (charts, drawings, clinical views, dithered visuals) straight into the user's view. When a request matches a script below:\n" +
		'1. Call `application` with action `script_load` and its name to load its instructions, before building the input. They list every field, the allowed values and examples.\n' +
		'2. Build `input` from real data in the conversation or tool results. Never invent numbers, dates or labels; ask if data is missing.\n' +
		"3. Call `application` with `{\"action\": \"script_run\", \"name\": \"<script>\", \"input\": {...}}`. The result appears in the user's view on its own: don't repeat it as text or a table, add at most a one-line summary.\n" +
		'4. If it returns an error, fix the input using the error message and retry once. If it fails again, tell the user what went wrong.\n' +
		"\nLeave out optional fields the user didn't ask for, and omit `title` unless the user wants a heading. Never call a script name as a tool of its own. To put a script's result into a markdown file, write a fenced code block whose language is the script's fence and whose body is `{\"script\": <the script's Ref JSON below>, \"input\": <the same input JSON>}`.";
	for (const script of scripts) {
		const instructions = script.metadata.instructions
			? path.join(script.directory, ...script.metadata.instructions.split('/'))
			: undefined;
		const ref = JSON.stringify({ name: script.name, version: script.metadata.version, plugin: script.plugin.id, pluginVersion: script.plugin.version });
		prompt += `\n- \`${script.name}\` (${script.title}) — ${script.description.replace(/\n/g, ' ')}${script.fence ? ` Fence: \`${script.fence}\`. Ref: \`${ref}\`.` : ''}${instructions ? ` Instructions: \`${instructions}\`` : ''}`;
	}
	return prompt;
}
