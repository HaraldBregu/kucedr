import { useEffect, useState } from 'react';
import type { CodingModel } from '@shared/coding_types';

// What a terminal bot on Claude Code can be set to: the models the user's own Claude Code offers, none until it has told them, and
// ultracode, unless it says the model picked has none.
export function useClaude(terminal: boolean): { readonly models: CodingModel[]; readonly ultra: (program: string, modelId?: string) => boolean } {
	const [models, setModels] = useState<CodingModel[]>([]);
	useEffect(() => {
		if (!terminal || models.length) return;
		let active = true;
		void window.coding
			.listModels('claude', true)
			.then((catalog) => active && setModels(catalog.providers.flatMap((provider) => provider.models)))
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [terminal, models.length]);
	return {
		models,
		ultra: (program, modelId) => {
			const picked = models.find((model) => model.id === modelId);
			return program === 'claude' && (!picked || picked.ultra === true);
		},
	};
}
