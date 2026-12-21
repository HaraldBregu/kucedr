export function formatSoul(soul: {
	tone: string;
	boundaries?: string;
	interactionStyle?: string;
	notes?: string;
}): string {
	return [
		`- **Tone:** ${soul.tone}`,
		...(soul.boundaries ? [`- **Boundaries:** ${soul.boundaries}`] : []),
		...(soul.interactionStyle ? [`- **Interaction style:** ${soul.interactionStyle}`] : []),
		...(soul.notes ? [`- **Notes:** ${soul.notes}`] : []),
	].join('\n');
}
