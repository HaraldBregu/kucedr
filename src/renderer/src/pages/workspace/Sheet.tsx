import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import i18next from 'i18next';
import { read, utils, type WorkBook } from 'xlsx';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { CodeMirrorEditorHandle } from './Editor';
import { isUtf8 } from './Utf8';

interface SheetViewerProps {
	readonly path: string;
	readonly revision: number;
	readonly zoom?: number;
	readonly query: string;
	readonly onMatchCount: (count: number | null) => void;
	readonly ref?: React.Ref<Pick<CodeMirrorEditorHandle, 'find' | 'clearSearch'>>;
}

const ROWS = 500;

interface SheetMatch {
	readonly sheet: string;
	readonly row: number;
	readonly column: number;
}

export function SheetViewer({ path, revision, zoom, query, onMatchCount, ref }: SheetViewerProps): React.JSX.Element {
	const [book, setBook] = useState<WorkBook>();
	const [sheet, setSheet] = useState('');
	const [error, setError] = useState('');
	const [spot, setSpot] = useState<SheetMatch | null>(null);
	const [range, setRange] = useState({ first: 0, last: ROWS });
	const scrollRef = useRef<HTMLDivElement>(null);
	const before = useRef<HTMLTableRowElement>(null);
	const after = useRef<HTMLTableRowElement>(null);
	const height = useRef<number | null>(null);
	const spotRef = useRef<HTMLTableCellElement>(null);
	const tables = useMemo(() => (book ? book.SheetNames.map((name) => utils.sheet_to_json<(string | null)[]>(book.Sheets[name], { header: 1, raw: false, defval: '' })) : []), [book]);
	const locate = useCallback((text: string): SheetMatch[] => {
		const needle = text.toLocaleLowerCase();
		const matches: SheetMatch[] = [];
		if (!book || !needle) return matches;
		tables.forEach((rows, table) => rows.forEach((row, index) => row.forEach((cell, column) => {
			if (cell && cell.toLocaleLowerCase().includes(needle)) matches.push({ sheet: book.SheetNames[table], row: index, column });
		})));
		return matches;
	}, [book, tables]);
	const count = useMemo(() => (book ? locate(query).length : null), [book, locate, query]);
	const rows = tables[book?.SheetNames.indexOf(sheet) ?? -1] ?? [];
	const total = rows.length;

	useEffect(() => {
		let active = true;
		void window.agent.readWorkspaceAsset(path)
			.then(({ data }) => {
				if (!active) return;
				const next = read(data, { type: 'array', dense: true, codepage: /\.[ct]sv$/i.test(path) && isUtf8(data) ? 65001 : undefined });
				setBook(next);
				setSheet((current) => (next.SheetNames.includes(current) ? current : (next.SheetNames[0] ?? '')));
			})
			.catch((cause: unknown) => {
				if (active) setError(cause instanceof Error ? cause.message : i18next.t('workspaceSidebar.fileError', 'Unable to open file.'));
			});
		return () => { active = false; };
	}, [path, revision]);
	useEffect(() => { onMatchCount(count); }, [count, onMatchCount]);
	useEffect(() => {
		const edges = [before.current, after.current].filter((edge) => edge !== null);
		if (!edges.length || typeof IntersectionObserver === 'undefined') return undefined;
		const observer = new IntersectionObserver((entries) => {
			const reached = entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target);
			if (!reached.length) return;
			const up = reached.some((edge) => edge === before.current);
			if (up) height.current = scrollRef.current?.scrollHeight ?? null;
			setRange(up ? { ...range, first: Math.max(0, range.first - ROWS) } : { ...range, last: range.last + ROWS });
		}, { root: scrollRef.current, rootMargin: '1000px 0px' });
		for (const edge of edges) observer.observe(edge);
		return () => observer.disconnect();
	}, [range, sheet, total]);
	useLayoutEffect(() => {
		if (height.current !== null && scrollRef.current) scrollRef.current.scrollTop += scrollRef.current.scrollHeight - height.current;
		height.current = null;
	}, [range]);
	useEffect(() => { spotRef.current?.scrollIntoView({ block: 'center', inline: 'center' }); }, [spot]);
	useImperativeHandle(ref, () => ({
		find(text, direction) {
			const matches = locate(text);
			const at = matches.findIndex((match) => match.sheet === spot?.sheet && match.row === spot.row && match.column === spot.column);
			const next = at === -1
				? matches.find((match) => match.sheet === sheet) ?? matches[0]
				: text === query ? matches[(at + (direction === 'next' ? 1 : matches.length - 1)) % matches.length] : matches[at];
			setSpot(next ?? null);
			if (!next) return;
			if (next.sheet !== sheet || next.row < range.first || next.row >= range.last) setRange({ first: Math.max(0, next.row - ROWS / 2), last: next.row + ROWS / 2 });
			setSheet(next.sheet);
		},
		clearSearch() {
			setSpot(null);
		},
	}));

	if (!book) return error ? <p className="p-4 text-sm text-destructive" role="alert">{error}</p> : <div className="flex-1" />;
	const needle = query.toLocaleLowerCase();

	return (
		<div className="flex min-h-0 flex-1 flex-col pt-14" style={{ zoom }}>
			{book.SheetNames.length > 1 ? (
				<Tabs value={sheet} onValueChange={(name: string) => { setSheet(name); setSpot(null); setRange({ first: 0, last: ROWS }); }} className="px-4 pb-2">
					<TabsList>{book.SheetNames.map((name) => <TabsTrigger key={name} value={name}>{name}</TabsTrigger>)}</TabsList>
				</Tabs>
			) : null}
			<div ref={scrollRef} className="min-h-0 flex-1 overflow-auto [overflow-anchor:none]">
				<Table>
					<TableBody>
						{range.first > 0 ? <TableRow key="before" ref={before}><TableCell /></TableRow> : null}
						{rows.slice(range.first, range.last).map((row, offset) => {
							const index = range.first + offset;
							return <TableRow key={index}>
								{row.map((cell, column) => {
									const match = needle !== '' && (cell ?? '').toLocaleLowerCase().includes(needle);
									const current = match && spot?.sheet === sheet && spot.row === index && spot.column === column;
									return <TableCell key={column} ref={current ? spotRef : undefined} aria-current={current || undefined} className={`whitespace-nowrap ${current ? 'bg-primary/70 text-primary-foreground' : match ? 'bg-primary/20' : ''}`}>{cell}</TableCell>;
								})}
							</TableRow>;
						})}
						{range.last < total ? <TableRow key="after" ref={after}><TableCell /></TableRow> : null}
					</TableBody>
				</Table>
			</div>
		</div>
	);
}
