import React from 'react';
import { Trash2 } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { BoardNote, BoardRead } from '@shared/board';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SettingsPanel, SettingsRow } from '@/pages/settings/components';

const LOOKS: Record<BoardRead['state'] | 'unread', React.ComponentProps<typeof Badge>['variant']> = {
	unread: 'outline',
	read: 'outline',
	skipped: 'outline',
	working: 'default',
	done: 'secondary',
	failed: 'destructive',
};

// One note on the board: who wrote it and when, its text, and a row for each bot mentioned in it with its state and why or report.
export default function Note({
	note,
	name,
	onDelete,
}: {
	readonly note: BoardNote;
	readonly name: (id: string) => string;
	readonly onDelete: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	return (
		<SettingsPanel>
			<SettingsRow
				title={<span className="block whitespace-pre-wrap break-words py-1">{note.text}</span>}
				description={t('settings.board.from', { name: name(note.from), time: new Date(note.at).toLocaleString() })}
				actions={
					<Button type="button" variant="ghost" size="icon-sm" aria-label={t('settings.board.delete')} title={t('settings.board.delete')} onClick={onDelete}>
						<Trash2 className="size-3.5" />
					</Button>
				}
			/>
			{note.bots.map((id) => {
				const read = note.reads[id];
				const state = read?.state ?? 'unread';
				const said = read?.report ?? read?.why;
				return (
					<SettingsRow
						key={id}
						title={`@${name(id)}`}
						description={said ? <span className="line-clamp-3 whitespace-pre-wrap break-words">{said}</span> : undefined}
						actions={<Badge variant={LOOKS[state]}>{t(`settings.board.states.${state}`)}</Badge>}
					/>
				);
			})}
		</SettingsPanel>
	);
}
