import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardList } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { BoardNote } from '@shared/board';
import type { Bot } from '@shared/bot';
import { SettingsEmptyState, SettingsPageHeader, SettingsPageShell, SettingsPanel } from '../../components';
import Note from './Note';

// ponytail: the board is read again every few seconds while the page is open; push its changes to the window if that ever weighs.
const EVERY_MS = 5000;

// The workspace board: the notes the bots and the main assistant left for each other, with what each bot named did with them.
export default function BoardSettingsPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [notes, setNotes] = useState<BoardNote[] | null>(null);
	const [bots, setBots] = useState<Bot[]>([]);
	const load = useCallback(() => {
		void Promise.all([window.bots.board(), window.bots.list()])
			.then(([board, list]) => {
				setNotes(board);
				setBots(list);
			})
			.catch(() => setNotes((current) => current ?? []));
	}, []);
	useEffect(() => {
		load();
		const timer = setInterval(load, EVERY_MS);
		return () => clearInterval(timer);
	}, [load]);
	const name = (id: string): string =>
		id === 'main' ? t('settings.board.main') : (bots.find((bot) => bot.id === id)?.name ?? t('settings.board.deleted'));

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.board.title')} description={t('settings.board.description')} />
			{notes === null ? null : notes.length ? (
				notes.map((note) => <Note key={note.id} note={note} name={name} onDelete={() => void window.bots.unpost(note.id).then(load)} />)
			) : (
				<SettingsPanel>
					<SettingsEmptyState icon={ClipboardList} title={t('settings.board.empty')} description={t('settings.board.emptyDescription')} />
				</SettingsPanel>
			)}
		</SettingsPageShell>
	);
}
