import { useEffect, useState } from 'react';
import { read, utils, type WorkBook } from 'xlsx';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function SheetViewer({ path, zoom }: { readonly path: string; readonly zoom?: number }): React.JSX.Element {
	const [book, setBook] = useState<WorkBook>();
	const [sheet, setSheet] = useState('');
	const [error, setError] = useState('');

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

	if (error) return <p className="p-4 text-sm text-destructive" role="alert">{error}</p>;
	if (!book) return <div className="flex-1" />;
	const rows = utils.sheet_to_json<string[]>(book.Sheets[sheet], { header: 1, raw: false, defval: '' });

	return (
		<div className="flex min-h-0 flex-1 flex-col pt-14" style={{ zoom }}>
			{book.SheetNames.length > 1 ? (
				<Tabs value={sheet} onValueChange={setSheet} className="px-4 pb-2">
					<TabsList>{book.SheetNames.map((name) => <TabsTrigger key={name} value={name}>{name}</TabsTrigger>)}</TabsList>
				</Tabs>
			) : null}
			<div className="min-h-0 flex-1 overflow-auto">
				<Table>
					<TableBody>
						{rows.map((row, index) => (
							<TableRow key={index}>
								{row.map((cell, column) => <TableCell key={column} className="whitespace-nowrap">{cell}</TableCell>)}
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
		</div>
	);
}
