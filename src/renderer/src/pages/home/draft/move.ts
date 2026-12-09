import { readDraft } from './read';
import { saveDraft } from './save';

export function moveDraft(from: string, to: string): void {
	const text = readDraft(from);
	if (!text) return;
	saveDraft(to, text);
	saveDraft(from, '');
}
