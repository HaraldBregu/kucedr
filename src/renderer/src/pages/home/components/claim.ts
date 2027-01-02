// The claims of a case answer: each sentence that states something, with the captures it cites as
// [capture:ID]. A sentence with none is unverified. Headings, questions and short fragments are left
// out, since they state nothing to check.
export interface Claim {
	readonly text: string;
	readonly captures: readonly string[];
}

const CITE = /\[capture:([\w-]+)\]/g;

export function claimsOf(markdown: string): Claim[] {
	return markdown
		.split('\n')
		.filter((line) => !/^\s*(#|```|\|?\s*-{3,})/.test(line))
		.flatMap((line) => line.replace(/^\s*([-*+]|\d+\.)\s+/, '').split(/(?<=[.!?](?:\s*\[capture:[\w-]+\])*)\s+(?=[A-Z0-9"\u201c(])/))
		.map((sentence) => ({
			text: sentence.replace(CITE, '').replace(/[*_`|]/g, '').replace(/\s+([.!?,;:])/g, '$1').replace(/\s+/g, ' ').trim(),
			captures: [...sentence.matchAll(CITE)].map((match) => match[1]),
		}))
		.filter((claim) => claim.text.length >= 25 && !claim.text.endsWith('?'));
}
