import { within } from './within';

export function samePathOrWithin(target: string, root: string): boolean {
	return within(target)(root);
}
