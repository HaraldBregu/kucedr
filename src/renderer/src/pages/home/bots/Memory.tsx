import { useEffect, useState, type ReactElement } from 'react';
import { Brain, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MemoryEntry } from '@shared/memory_types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { BotRow } from './Row';
import { BotSection } from './Section';
import { EditDialog } from '../../settings/pages/browser/EditDialog';

// What one bot remembers, with each fact to edit or forget.
export function BotMemory({ id }: { readonly id: string }): ReactElement {
	const { t } = useTranslation();
	const [facts, setFacts] = useState<MemoryEntry[]>([]);
	const [editing, setEditing] = useState<MemoryEntry>();
	const [error, setError] = useState('');
	const [open, setOpen] = useState(false);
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
		<>
		<BotSection title={t('bots.memory', 'Memory')}>
			<button type="button" aria-expanded={open} className="block w-full text-left outline-none hover:bg-muted focus-visible:bg-muted" onClick={() => setOpen(!open)}>
				<BotRow icon={Brain} title={<span title={t('bots.memoryHint', 'What the bot remembers from its own chats and tasks, kept apart from your main memory.')}>{t('bots.memory', 'Memory')}</span>}>
					<span className="flex shrink-0 items-center gap-1.5 px-2 text-sm text-muted-foreground">
						{t('bots.facts', { count: facts.length, defaultValue: '{{count}} facts' })}
						<ChevronRight className={cn('size-4 transition-transform', open && 'rotate-90')} />
					</span>
				</BotRow>
			</button>
			{open && facts.length === 0 && <p className="border-t border-border/60 px-3 py-3 text-sm text-muted-foreground">{t('bots.memoryEmpty', 'Nothing remembered yet.')}</p>}
			{open &&
				facts.map((fact) => (
					<div key={fact.id} className="flex items-start gap-1 border-t border-border/60 py-1.5 pr-1.5 pl-10 text-sm">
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
					</div>
				))}
		</BotSection>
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
		</>
	);
}
