import type { Persona } from '../../shared/personas';

const LINK = /[a-z][a-z0-9+.-]*:\/\/|\bwww\.|\]\s*\(|<\s*a[\s>]|<\s*\/?\s*persona_instructions|\bmailto:|\bdata:/i;
const CONTROL = /(?![\t\n\r])[\p{Cc}\p{Cf}]/u;

export function checkUntrusted({ manifest, instructions }: Persona): void {
	const texts = { title: manifest.title, description: manifest.description ?? '', instructions };
	for (const [field, text] of Object.entries(texts)) {
		if (LINK.test(text)) throw new Error(`The ${field} holds a link or markup, which an imported persona cannot have.`);
		if (CONTROL.test(text)) throw new Error(`The ${field} holds control or hidden direction characters.`);
	}
}
