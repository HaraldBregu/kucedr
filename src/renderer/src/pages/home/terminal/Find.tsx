import { useEffect, useRef, type ReactElement } from 'react';
import { ArrowDown, ArrowUp, CaseSensitive, Regex, WholeWord, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toggle } from '@/components/ui/toggle';
import { binding, type Command } from './keys';
import type { Live } from './live';

const inFind: readonly Command[] = ['find', 'next', 'previous', 'case', 'word', 'regex', 'escape'];

// VS Code's terminal find widget: Enter goes to the match above, as the terminal is searched from the bottom up.
export function Find({ live }: { readonly live: Live }): ReactElement {
	const input = useRef<HTMLInputElement>(null);
	const { find } = live;

	useEffect(() => {
		live.focusFind = () => input.current?.select();
		live.focusFind();
		return () => {
			live.focusFind = undefined;
		};
	}, [live]);

	const toggle = 'h-6 min-w-6 px-0';
	return (
		<div className="absolute top-2 right-4 z-10 flex items-center gap-1 rounded-md border bg-popover p-1 shadow-sm">
			<Input
				ref={input}
				defaultValue={find.query}
				placeholder="Find"
				className="h-7 w-48"
				onChange={(event) => {
					find.query = event.target.value;
					live.search(false, true);
				}}
				onKeyDown={(event) => {
					if (event.key === 'Enter') {
						live.search(!event.shiftKey);
						event.preventDefault();
						return;
					}
					const bound = binding(event.nativeEvent);
					if (bound && 'command' in bound && inFind.includes(bound.command) && live.run(bound.command)) event.preventDefault();
				}}
			/>
			<Toggle className={toggle} title="Match Case" pressed={find.caseSensitive} onPressedChange={() => live.run('case')}>
				<CaseSensitive />
			</Toggle>
			<Toggle className={toggle} title="Match Whole Word" pressed={find.wholeWord} onPressedChange={() => live.run('word')}>
				<WholeWord />
			</Toggle>
			<Toggle className={toggle} title="Use Regular Expression" pressed={find.regex} onPressedChange={() => live.run('regex')}>
				<Regex />
			</Toggle>
			<Button type="button" variant="ghost" size="icon-xs" title="Previous Match" onClick={() => live.search(true)}>
				<ArrowUp />
			</Button>
			<Button type="button" variant="ghost" size="icon-xs" title="Next Match" onClick={() => live.search()}>
				<ArrowDown />
			</Button>
			<Button type="button" variant="ghost" size="icon-xs" title="Close" onClick={() => live.run('escape')}>
				<X />
			</Button>
		</div>
	);
}
