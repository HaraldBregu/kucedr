// The day a record was saved, for the model to weigh its age. Never how long ago: that would change the prompt on every run.
export function dated(text: string, createdAt: string | undefined): string {
	return createdAt ? `${text} (saved ${createdAt.slice(0, 10)})` : text;
}
