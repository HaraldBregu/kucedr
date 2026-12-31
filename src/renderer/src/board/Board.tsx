import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardList } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { BoardNote } from '@shared/board';
import type { Bot } from '@shared/bot';
import { SettingsEmptyState, SettingsPanel } from '@/pages/settings/components';
import Note from './Note';

// ponytail: the board is read again every few seconds while it is shown; push its changes to the window if that ever weighs.
const EVERY_MS = 5000;

// The board of the window's workspace: the notes the bots and the main assistant left for each other, newest first, with what each bot named did with them.
export function Board(): React.JSX.Element | null {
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

	if (notes === null) return null;
	if (!notes.length)
		return (
			<SettingsPanel>
				<SettingsEmptyState icon={ClipboardList} title={t('settings.board.empty')} description={t('settings.board.emptyDescription')} />
			</SettingsPanel>
		);
	return (
		<>
			{notes.map((note) => (
				<Note key={note.id} note={note} name={name} onDelete={() => void window.bots.unpost(note.id).then(load)} />
			))}
		</>
	);
}
