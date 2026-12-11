// Rewrites a bot's description with the workspace's default model.
export async function enhance(input: { readonly name: string; readonly prompt: string; readonly goal: string }): Promise<string> {
	const [provider, modelId] = await Promise.all([window.agent.getProvider(), window.agent.getModelId()]);
	const task = input.goal.trim();
	const text = await window.models.text.generateText({
		providerId: provider?.id,
		modelId,
		prompt: [
			'You write system prompts for AI agents. Rewrite the draft below into a clear, complete system prompt for the bot.',
			'Address the bot as "you". Open with one or two lines that say what the bot is for, since other bots read them to decide what to ask it.',
			'Then cover its role, how it should work and what it hands back, in the shape that fits the job: a research bot needs sources and a way to check them, a writing bot needs tone and format, a coding bot needs conventions and how to verify its work.',
			task
				? 'The bot also runs the task below on its own, without anyone to ask. Fit the prompt to that task: the steps it takes, what counts as done and what it reports.'
				: '',
			'Keep every fact and instruction from the draft and invent none. Write in the language of the draft. Reply with the prompt alone, with no preamble and no code fence.',
			input.name.trim() ? `<name>\n${input.name.trim()}\n</name>` : '',
			task ? `<task>\n${task}\n</task>` : '',
			`<draft>\n${input.prompt.trim()}\n</draft>`,
		]
			.filter(Boolean)
			.join('\n\n'),
	});
	return text.trim().slice(0, 20000);
}
