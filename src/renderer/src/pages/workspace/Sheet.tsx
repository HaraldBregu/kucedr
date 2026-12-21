import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { read, utils, type WorkBook } from 'xlsx';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { CodeMirrorEditorHandle } from './Editor';

interface SheetViewerProps {
	readonly path: string;
	readonly zoom?: number;
	readonly query: string;
	readonly onMatchCount: (count: number | null) => void;
	readonly ref?: React.Ref<Pick<CodeMirrorEditorHandle, 'find' | 'clearSearch'>>;
}

interface SheetMatch {
	readonly sheet: string;
	readonly row: number;
	readonly column: number;
}

export function SheetViewer({ path, zoom, query, onMatchCount, ref }: SheetViewerProps): React.JSX.Element {
	const [book, setBook] = useState<WorkBook>();
	const [sheet, setSheet] = useState('');
	const [error, setError] = useState('');
	const [spot, setSpot] = useState<SheetMatch | null>(null);
	const spotRef = useRef<HTMLTableCellElement>(null);
	const tables = useMemo(() => (book ? book.SheetNames.map((name) => utils.sheet_to_json<(string | null)[]>(book.Sheets[name], { header: 1, raw: false, defval: '' })) : []), [book]);
	const locate = (text: string): SheetMatch[] => {
		const needle = text.toLocaleLowerCase();
		if (!book || !needle) return [];
		return tables.flatMap((rows, table) => rows.flatMap((row, index) => row.flatMap((cell, column) => ((cell ?? '').toLocaleLowerCase().includes(needle) ? [{ sheet: book.SheetNames[table], row: index, column }] : []))));
	};
	const count = book ? locate(query).length : null;

	useEffect(() => {
		let active = true;
		setError('');
		setBook(undefined);
		void window.agent.readWorkspaceAsset(path)
			.then(({ data }) => {
				if (!active) return;
				const next = read(data, { type: 'array', dense: true });
				setBook(next);
				setSheet(next.SheetNames[0] ?? '');
			})
			.catch((cause: unknown) => {
				if (active) setError(cause instanceof Error ? cause.message : 'Unable to open file.');
			});
		return () => { active = false; };
	}, [path]);
	useEffect(() => { onMatchCount(count); }, [count, onMatchCount]);
	useEffect(() => { spotRef.current?.scrollIntoView({ block: 'center', inline: 'center' }); }, [spot]);
	useImperativeHandle(ref, () => ({
		find(text, direction) {
			const matches = locate(text);
			const at = matches.findIndex((match) => match.sheet === spot?.sheet && match.row === spot.row && match.column === spot.column);
			const next = at === -1
				? matches.find((match) => match.sheet === sheet) ?? matches[0]
				: text === query ? matches[(at + (direction === 'next' ? 1 : matches.length - 1)) % matches.length] : matches[at];
			setSpot(next ?? null);
			if (next) setSheet(next.sheet);
		},
		clearSearch() {
			setSpot(null);
		},
	}));

	if (error) return <p className="p-4 text-sm text-destructive" role="alert">{error}</p>;
	if (!book) return <div className="flex-1" />;
	const rows = tables[book.SheetNames.indexOf(sheet)] ?? [];
	const needle = query.toLocaleLowerCase();

	return (
		<div className="flex min-h-0 flex-1 flex-col pt-14" style={{ zoom }}>
			{book.SheetNames.length > 1 ? (
				<Tabs value={sheet} onValueChange={(name: string) => { setSheet(name); setSpot(null); }} className="px-4 pb-2">
					<TabsList>{book.SheetNames.map((name) => <TabsTrigger key={name} value={name}>{name}</TabsTrigger>)}</TabsList>
				</Tabs>
			) : null}
			<div className="min-h-0 flex-1 overflow-auto">
				<Table>
					<TableBody>
						{rows.map((row, index) => (
							<TableRow key={index}>
								{row.map((cell, column) => {
									const match = needle !== '' && (cell ?? '').toLocaleLowerCase().includes(needle);
									const current = match && spot?.sheet === sheet && spot.row === index && spot.column === column;
									return <TableCell key={column} ref={current ? spotRef : undefined} aria-current={current || undefined} className={`whitespace-nowrap ${current ? 'bg-primary/70 text-primary-foreground' : match ? 'bg-primary/20' : ''}`}>{cell}</TableCell>;
								})}
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
		</div>
	);
}
