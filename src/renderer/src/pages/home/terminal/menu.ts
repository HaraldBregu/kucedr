import type { TFunction } from 'i18next';
import { choose, type Choice } from '../browser/choose';
import { accelerator } from './accelerator';
import { ask } from './ask';
import { beside } from './beside';
import type { Command } from './keys';
import type { Live } from './live';
import { output } from './output';
import type { Block } from './track';
import { whole } from './whole';

// The menu of one of a terminal's commands, or of the terminal, after those of the command under the pointer: pane tells whether
// there are others beside it and whether it can be closed.
export function menu(live: Live, t: TFunction, block?: Block, pane?: { readonly several: boolean; readonly closable: boolean }): void {
	const { term, track } = live;
	const act = (label: string, command: Command, enabled = true): Choice => ({ label, accelerator: accelerator(command), enabled, run: () => void live.run(command) });
	const copy = (label: string, text: () => string): Choice => ({ label, run: () => navigator.clipboard.writeText(text()) });
	const ofBlock: Choice[] = block
		? [
				copy(t('terminal.copyCommand', 'Copy Command'), () => block.text),
				copy(t('terminal.copyOutput', 'Copy Output'), () => output(term, block)),
				copy(t('terminal.copyBoth', 'Copy Command and Output'), () => whole(term, block)),
				{ label: t('terminal.again', 'Use Again'), enabled: !track.current?.output, run: () => live.insert(block.text) },
				// A bot's terminal has no chat beside it.
				...(live.program || !beside ? [] : [{ label: t('terminal.ask', 'Ask in Chat'), run: () => ask(live, block) }]),
			]
		: [];
	const ofAll: Choice[] = [
		act(t('terminal.copy', 'Copy'), 'copy', term.hasSelection() || Boolean(track.selected)),
		act(t('terminal.paste', 'Paste'), 'paste'),
		act(t('terminal.selectAll', 'Select All'), 'selectAll'),
		...(live.program || !beside || !term.hasSelection() ? [] : [{ label: t('terminal.askSelection', 'Ask About Selection'), run: () => ask(live) }]),
		'separator',
		act(t('terminal.find', 'Find'), 'find'),
		...(track.blocks.length ? [act(t('terminal.recent', 'Recent Commands'), 'recent')] : []),
		act(t('terminal.clear', 'Clear'), 'clear'),
		'separator',
		act(t('terminal.splitRight', 'Split Right'), 'splitRight'),
		act(t('terminal.splitDown', 'Split Down'), 'splitDown'),
		act(t('terminal.maximize', 'Maximize or Restore'), 'maximize', pane?.several),
		act(t('terminal.close', 'Close'), 'close', pane?.closable),
	];
	void choose(pane ? [...ofBlock, ...(ofBlock.length ? (['separator'] as const) : []), ...ofAll] : ofBlock).catch(() => undefined);
}
