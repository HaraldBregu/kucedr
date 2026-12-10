import { sameWord } from './word';

const groups = [
	['like', 'prefer', 'enjoy', 'love', 'favorite', 'favourite'],
	['live', 'based', 'home', 'reside'],
	['work', 'job', 'employer', 'career', 'occupation'],
	['budget', 'spend', 'cost', 'price', 'money', 'afford'],
	['product', 'app', 'application'],
	['trip', 'travel', 'holiday', 'vacation'],
	['study', 'learn', 'course'],
];

export function related(term: string): string[] {
	return [
		term,
		...groups.filter((group) => group.some((word) => sameWord(term, word))).flat(),
	];
}
