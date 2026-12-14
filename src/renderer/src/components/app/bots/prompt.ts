const clip = (text: string, max: number): string => text.replace(/\s+/g, ' ').trim().slice(0, max);

// The image prompt for a bot's avatar, drawn like the pictures in resources/bots: the name, detail and what the bot does
// give the character its look, outfit and prop; a character, such as one from a film, is drawn in place of the dragon.
export function avatarPrompt({ name, detail, description, character }: { readonly name: string; readonly detail: string; readonly description: string; readonly character: string }): string {
	const who = clip(character, 300);
	const called = clip(name, 60);
	const role = clip(detail, 60);
	const work = clip(description, 600);
	return [
		'A square avatar picture for an AI assistant, drawn as a cartoon mascot.',
		who ? `The character: ${who}, easy to recognise, redrawn in the style below.` : 'The character: a cute, friendly young dragon with small horns and big expressive eyes.',
		called && `Its name is "${called}"; let the name shape its personality, expression and colours.`,
		role && `Its role: ${role}.`,
		work && `What it does, for context only: ${work}`,
		(role || work) && 'Give it clothes and one clear prop in its hands that show this role at a glance.',
		'Style: bold, clean dark brown outlines, flat bright colours with soft shading, rosy cheeks, a warm and cheerful expression, like a polished vector sticker.',
		'Composition: head and shoulders, centred, facing the viewer, filling most of the frame, on a plain pale sky-blue background.',
		'No text, letters, numbers, logos, watermarks, borders or frames anywhere in the picture.',
	]
		.filter(Boolean)
		.join(' ');
}
