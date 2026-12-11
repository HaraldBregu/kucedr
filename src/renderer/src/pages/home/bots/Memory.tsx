import { useEffect, useState, type ReactElement } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MemoryEntry } from '@shared/memory_types';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { EditDialog } from '../../settings/pages/browser/EditDialog';
import { SettingsPanel } from '../../settings/components';

// What one bot remembers, with each fact to edit or forget.
export function BotMemory({ id }: { readonly id: string }): ReactElement {
	const { t } = useTranslation();
	const [facts, setFacts] = useState<MemoryEntry[]>([]);
	const [editing, setEditing] = useState<MemoryEntry>();
	const [error, setError] = useState('');
	const fail = (reason: unknown): void => setError(reason instanceof Error ? reason.message : String(reason));
	const reload = (): void => {
		setError('');
		void window.bots
			.memory(id)
			.then((entries) => setFacts(entries.filter((entry) => !entry.retiredAt)))
			.catch(fail);
	};
	useEffect(reload, [id]);
	return (
		<SettingsPanel>
		<div className="flex flex-col gap-2 p-4">
			<div className="flex flex-col gap-0.5">
				<Label>{t('bots.memory', 'Memory')}</Label>
				<p className="text-xs text-muted-foreground">
					{t('bots.memoryHint', 'What the bot remembers from its own chats and tasks, kept apart from your main memory.')}
				</p>
			</div>
			{facts.length === 0 && <p className="text-sm text-muted-foreground">{t('bots.memoryEmpty', 'Nothing remembered yet.')}</p>}
			<ul className="grid gap-1">
				{facts.map((fact) => (
					<li key={fact.id} className="flex items-start gap-1 text-sm">
						<span className="min-w-0 flex-1 py-1 break-words">{fact.fact}</span>
						<Button type="button" variant="ghost" size="icon-sm" aria-label={t('common.edit')} title={t('common.edit')} onClick={() => setEditing(fact)}>
							<Pencil />
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label={t('common.delete')}
							title={t('common.delete')}
							onClick={() => void window.bots.forgetMemory(id, fact.id).then(reload).catch(fail)}
						>
							<Trash2 />
						</Button>
					</li>
				))}
			</ul>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
			<EditDialog
				title={t('settings.memory.editFact')}
				fields={[{ name: 'fact', label: t('settings.memory.fact') }]}
				values={editing ? { fact: editing.fact } : null}
				onClose={() => setEditing(undefined)}
				onSave={async (values) => {
					if (!editing) return;
					await window.bots.updateMemory(id, editing.id, values.fact ?? '');
					reload();
				}}
			/>
		</div>
		</SettingsPanel>
	);
}
