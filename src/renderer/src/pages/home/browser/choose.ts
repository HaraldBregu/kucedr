import type { ContextMenuDescriptor } from '../../../../../shared/window_types';

const LABEL_MAX = 80;

export type Choice =
	| 'separator'
	| { readonly label: string; readonly accelerator?: string; readonly enabled?: boolean; readonly run: () => void | Promise<void> }
	| { readonly label: string; readonly items: readonly Choice[] };

export async function choose(choices: readonly Choice[]): Promise<void> {
	const runs: (() => void | Promise<void>)[] = [];
	const describe = (list: readonly Choice[]): ContextMenuDescriptor[] =>
		list.map((choice) => {
			if (choice === 'separator') return { type: 'separator' };
			const label = choice.label.slice(0, LABEL_MAX);
			if ('items' in choice) return { type: 'submenu', label, items: describe(choice.items) };
			const id = String(runs.push(choice.run) - 1);
			return { id, label, accelerator: choice.accelerator, enabled: choice.enabled };
		});
	const picked = await window.win.showContextMenu(describe(choices));
	if (picked !== null) await runs[Number(picked)]();
}
