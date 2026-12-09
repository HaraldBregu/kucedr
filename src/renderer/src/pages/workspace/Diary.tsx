import { useState } from 'react';
import { NotebookPen } from 'lucide-react';
import { it } from 'react-day-picker/locale';
import { useTranslation } from 'react-i18next';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface WorkspaceDiaryProps {
	readonly entries: WorkspaceTreeEntry[];
	readonly selectedPath: string | null;
	readonly onFileSelect: (file: WorkspaceTreeEntry) => void;
	readonly onError: (message: string) => void;
}

export function WorkspaceDiary({ entries, selectedPath, onFileSelect, onError }: WorkspaceDiaryProps): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const [open, setOpen] = useState(false);
	const folder = entries.find((entry) => entry.type === 'directory' && entry.name === 'diary');
	const day = (name: string): Date[] => {
		const match = /^(\d{4})-(\d{2})-(\d{2})\.md$/.exec(name);
		return match ? [new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))] : [];
	};
	const selected = selectedPath?.split(/[\\/]/) ?? [];
	const show = (date: Date): void => {
		const name = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}.md`;
		setOpen(false);
		onError('');
		void (async () => {
			if (!folder) await window.agent.createWorkspaceDirectory('', 'diary');
			const path = folder?.children?.find((entry) => entry.type === 'file' && entry.name === name)?.path ?? await window.agent.createWorkspaceFile('diary', name);
			onFileSelect({ type: 'file', name, path });
		})().catch((cause: unknown) => {
			onError(cause instanceof Error ? cause.message : t('workspaceSidebar.actionError', 'Unable to change Workspace files.'));
		});
	};
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button type="button" variant="ghost" size="icon-sm" aria-label={t('workspaceSidebar.diary', 'Diary')} title={t('workspaceSidebar.diary', 'Diary')} className="text-muted-foreground"><NotebookPen /></Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-auto p-0">
				<Calendar
					mode="single"
					locale={i18n.language.startsWith('it') ? it : undefined}
					selected={selected.length === 2 && selected[0] === 'diary' ? day(selected[1])[0] : undefined}
					modifiers={{ written: (folder?.children ?? []).flatMap((entry) => entry.type === 'file' ? day(entry.name) : []) }}
					modifiersClassNames={{ written: '[&>button]:font-semibold [&>button]:underline' }}
					onDayClick={show}
				/>
				<div className="border-t p-2">
					<Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => show(new Date())}>{t('workspaceSidebar.diaryToday', "Today's entry")}</Button>
				</div>
			</PopoverContent>
		</Popover>
	);
}
