import { useEffect, useRef, type ReactElement } from 'react';
import { ArrowDown, ArrowUp, CaseSensitive, Regex, WholeWord, X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toggle } from '@/components/ui/toggle';
import { cn } from '@/lib/utils';
import { binding, type Command } from './keys';
import type { Live } from './live';

const inFind: readonly Command[] = ['find', 'next', 'previous', 'case', 'word', 'regex', 'escape'];
const maximum = 1000;

// The terminal's find bar: Enter goes to the match above, as the terminal is searched from the bottom up.
export function Find({ live }: { readonly live: Live }): ReactElement {
	const { t } = useTranslation();
	const input = useRef<HTMLInputElement>(null);
	const { find } = live;

	useEffect(() => {
		input.current?.focus();
		input.current?.select();
	}, [find.asked]);

	const count = find.broken
		? t('terminal.badPattern', 'Not a pattern')
		: !find.query
			? ''
			: find.count
				? t('terminal.matches', { at: find.at || '?', total: find.count >= maximum ? `${maximum}+` : find.count, defaultValue: '{{at}} of {{total}}' })
				: t('terminal.noMatches', 'No results');
	const options = [
		{ label: t('terminal.matchCase', 'Match Case'), command: 'case', on: find.caseSensitive, icon: <CaseSensitive /> },
		{ label: t('terminal.wholeWord', 'Match Whole Word'), command: 'word', on: find.wholeWord, icon: <WholeWord /> },
		{ label: t('terminal.regex', 'Use Regular Expression'), command: 'regex', on: find.regex, icon: <Regex /> },
	] as const;
	const none = !find.count;
	return (
		<div
			className="absolute top-1.5 right-4 z-20 flex w-110 max-w-[calc(100%-2rem)] flex-wrap items-center justify-end gap-0.5 rounded-md border bg-popover p-1 shadow-sm"
			onMouseDown={(event) => event.target !== input.current && event.preventDefault()}
		>
			<Input
				key={find.asked}
				ref={input}
				defaultValue={find.query}
				placeholder={t('terminal.find', 'Find')}
				aria-label={t('terminal.find', 'Find')}
				className="h-6 min-w-16 flex-1 text-xs"
				onChange={(event) => find.type(event.target.value)}
				onKeyDown={(event) => {
					if (event.key === 'Enter') {
						find.go(!event.shiftKey);
						event.preventDefault();
						return;
					}
					const bound = binding(event.nativeEvent);
					if (bound && 'command' in bound && inFind.includes(bound.command) && live.run(bound.command)) event.preventDefault();
				}}
			/>
			<span role="status" className={cn('w-24 shrink-0 truncate px-1 text-center text-[11px] tabular-nums text-muted-foreground', find.query && none && 'text-destructive')}>
				{count}
			</span>
			{options.map(({ label, command, on, icon }) => (
				<Toggle key={command} className="h-6 min-w-6 px-0" title={label} aria-label={label} pressed={on} onPressedChange={() => live.run(command)}>
					{icon}
				</Toggle>
			))}
			<Button type="button" variant="ghost" size="icon-xs" aria-label={t('terminal.previousMatch', 'Previous Match')} disabled={none} onClick={() => find.go(true)}>
				<ArrowUp />
			</Button>
			<Button type="button" variant="ghost" size="icon-xs" aria-label={t('terminal.nextMatch', 'Next Match')} disabled={none} onClick={() => find.go(false)}>
				<ArrowDown />
			</Button>
			<Button type="button" variant="ghost" size="icon-xs" aria-label={t('common.close', 'Close')} onClick={find.close}>
				<X />
			</Button>
		</div>
	);
}
