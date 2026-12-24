import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import i18next from 'i18next';
import { read, utils, type WorkBook } from 'xlsx';
import { Near } from '@/components/near';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useWhole } from '@/hooks/whole';
import type { CodeMirrorEditorHandle } from './Editor';
import { isUtf8 } from './Utf8';

// How many rows are drawn at first; each time the end of them comes near it is at least twice as many.
const ROWS = 200;

interface SheetViewerProps {
	readonly path: string;
	readonly revision: number;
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

export function SheetViewer({ path, revision, zoom, query, onMatchCount, ref }: SheetViewerProps): React.JSX.Element {
	const [book, setBook] = useState<WorkBook>();
	const [sheet, setSheet] = useState('');
	const [error, setError] = useState('');
	const [spot, setSpot] = useState<SheetMatch | null>(null);
	const [drawn, setDrawn] = useState(ROWS);
	const [height, setHeight] = useState(0);
	const tableRef = useRef<HTMLTableElement>(null);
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
	useWhole(() => setDrawn(Infinity));
	useEffect(() => { onMatchCount(count); }, [count, onMatchCount]);
	useEffect(() => { spotRef.current?.scrollIntoView({ block: 'center', inline: 'center' }); }, [spot]);
	// How tall the first rows are tells how long the sheet is; its scroll bar keeps to that while more of it is drawn.
	useLayoutEffect(() => {
		const table = tableRef.current;
		if (table?.rows.length) setHeight(table.offsetHeight / table.rows.length);
	}, [book, sheet]);
	useImperativeHandle(ref, () => ({
		find(text, direction) {
			const matches = locate(text);
			const at = matches.findIndex((match) => match.sheet === spot?.sheet && match.row === spot.row && match.column === spot.column);
			const next = at === -1
				? matches.find((match) => match.sheet === sheet) ?? matches[0]
				: text === query ? matches[(at + (direction === 'next' ? 1 : matches.length - 1)) % matches.length] : matches[at];
			setSpot(next ?? null);
			if (!next) return;
			setSheet(next.sheet);
			setDrawn((count) => Math.max(count, next.row + ROWS));
		},
		clearSearch() {
			setSpot(null);
		},
	}));

	if (!book) return error ? <p className="p-4 text-sm text-destructive" role="alert">{error}</p> : <div className="flex-1" />;
	const rest = total - drawn;
	const needle = query.toLocaleLowerCase();

	return (
		<div className="flex min-h-0 flex-1 flex-col pt-14" style={{ zoom }}>
			{book.SheetNames.length > 1 ? (
				<Tabs value={sheet} onValueChange={(name: string) => { setSheet(name); setSpot(null); setDrawn(ROWS); }} className="px-4 pb-2">
					<TabsList>{book.SheetNames.map((name) => <TabsTrigger key={name} value={name}>{name}</TabsTrigger>)}</TabsList>
				</Tabs>
			) : null}
			<div className="min-h-0 flex-1 overflow-auto">
				<div className="flex flex-col" style={{ minHeight: rest > 0 ? rows.length * height : undefined }}>
					<Table ref={tableRef}>
						<TableBody>
							{rows.slice(0, drawn).map((row, index) => (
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
					{rest > 0 ? <Near key={`${sheet} ${drawn}`} className="flex-1" onNear={(reach) => setDrawn(drawn + Math.max(drawn, Math.ceil(rest * reach)))} /> : null}
				</div>
			</div>
		</div>
	);
}
