import { useEffect, useState } from 'react';
import type { CodingModel } from '@shared/coding_types';

// The models the user's own Claude Code offers, none until it has told them: what the terminals of a bot on Claude Code can run
// while Claude Code is not signed in under Settings > Coding.
export function useClaude(needed: boolean): readonly CodingModel[] {
	const [models, setModels] = useState<CodingModel[]>([]);
	useEffect(() => {
		if (!needed) return;
		let active = true;
		void window.coding
			.listModels('claude', true)
			.then((catalog) => active && setModels(catalog.providers.flatMap((provider) => provider.models)))
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [needed]);
	return models;
}
