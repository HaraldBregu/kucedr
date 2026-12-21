import { useCallback, useState, type ReactElement } from 'react';
import { Plus, SquareTerminal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Terminal } from './Terminal';

// The home chat's terminal drawer, laid out as in VS Code: the shown terminal, and at its right the list of terminals, a
// terminal's split panes bracketed together. Each terminal is a shell in cwd; those not shown keep running. Closing the last
// one calls onEmpty.
// ponytail: panes are named Terminal 1, 2… in the order they opened; the shell's own title when one is wanted.
export function Drawer({ cwd, onEmpty }: { readonly cwd?: string; readonly onEmpty: () => void }): ReactElement {
	const [groups, setGroups] = useState<string[]>(() => [crypto.randomUUID()]);
	const [active, setActive] = useState(groups[0]);
	const [panes, setPanes] = useState<Record<string, string[]>>({});
	const [names, setNames] = useState<Record<string, number>>({});
	const report = useCallback((group: string, ids: string[]): void => {
		setNames((current) => {
			const added = ids.filter((id) => !(id in current));
			if (added.length === 0) return current;
			let count = Object.keys(current).length;
			return { ...current, ...Object.fromEntries(added.map((id) => [id, ++count])) };
		});
		setPanes((current) => (current[group]?.join() === ids.join() ? current : { ...current, [group]: ids }));
	}, []);
	const add = (): void => {
		const id = crypto.randomUUID();
		setGroups((current) => [...current, id]);
		setActive(id);
	};
	const close = (group: string): void => {
		const left = groups.filter((id) => id !== group);
		if (left.length === 0) return onEmpty();
		setGroups(left);
		if (group === active) setActive(left[Math.max(0, groups.indexOf(group) - 1)]);
	};

	return (
		<div className="flex min-h-0 min-w-0 flex-1">
			{groups.map((group) => (
				<div key={group} className={cn('flex min-h-0 min-w-0 flex-1 flex-col', group !== active && 'hidden')}>
					<Terminal session={group} cwd={cwd} onPanes={(ids) => report(group, ids)} />
				</div>
			))}
			<div className="flex w-52 shrink-0 flex-col border-l">
				<div className="flex items-center justify-end p-1">
					<Button type="button" variant="ghost" size="icon-xs" title="New Terminal" aria-label="New Terminal" onClick={add}>
						<Plus />
					</Button>
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto px-1 pb-1">
					{groups.map((group) =>
						(panes[group] ?? [group]).map((id, index, ids) => (
							<div
								key={id}
								className={cn(
									'group/row flex h-7 items-center gap-1.5 rounded-md pr-1 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground',
									group === active && 'bg-accent text-accent-foreground'
								)}
							>
								<button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 pl-1.5 text-left" onClick={() => setActive(group)}>
									{ids.length > 1 && (
										<span className="w-3 shrink-0 font-mono text-xs">{index === 0 ? '┌' : index === ids.length - 1 ? '└' : '├'}</span>
									)}
									<SquareTerminal className="size-4 shrink-0" strokeWidth={1.8} />
									<span className="truncate">Terminal {names[id] ?? ''}</span>
								</button>
								{index === 0 && (
									<Button
										type="button"
										variant="ghost"
										size="icon-xs"
										title="Kill Terminal"
										aria-label="Kill Terminal"
										className="opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100"
										onClick={() => close(group)}
									>
										<X />
									</Button>
								)}
							</div>
						))
					)}
				</div>
			</div>
		</div>
	);
}
