import { useEffect, useState, type ReactElement } from 'react';
import i18next from 'i18next';
import { Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotTaskInput } from '@shared/bot';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Task } from '@/hooks/tasks';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { Picker } from '@/pages/home/bots/Picker';
import { BotRow } from '@/pages/home/bots/Row';
import { BotTaskRow } from '@/pages/home/bots/Task';
import { modelGroups, type ModelGroup } from '@/pages/home/groups';
import { SettingsPageHeader, SettingsPageShell } from '@/pages/settings/components';
import { DEFAULT_MONTH_COST, DEFAULT_RUN_TOKENS } from '@/pages/settings/pages/tasks/defaults';
import { TASK_TOOLS } from '@/pages/settings/pages/tasks/tools';
import { taskStart } from './start';
import { taskTitle } from './title';

export default function TaskForm({ id, onClose }: { readonly id?: string; readonly onClose: (id?: string) => void }): ReactElement {
	const { t } = useTranslation();
	const [task, setTask] = useState<BotTaskInput>({ text: '' });
	const [stored, setStored] = useState<Task>();
	const [others, setOthers] = useState<BotTaskInput[]>([]);
	const [bots, setBots] = useState<Bot[]>([]);
	const [groups, setGroups] = useState<ModelGroup[]>([]);
	const [tools, setTools] = useState<string[]>([]);
	const [loading, setLoading] = useState(id !== undefined);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');

	useEffect(() => {
		void window.bots
			.list()
			.then(setBots)
			.catch(() => undefined);
		void (window.provider?.list('models').catch(() => []) ?? Promise.resolve([]))
			.then((configured) => modelGroups(configured.find((provider) => provider.id === CUSTOM_PROVIDER_ID)))
			.then(setGroups)
			.catch(() => setGroups(providerIdsFor('llm').map((group) => ({ id: group, models: providerModels(group, 'llm') }))));
		void window.tasks
			.status()
			.then((tasks) => {
				setOthers(tasks.filter((item) => item.id !== id).map((item) => ({ id: item.id, text: item.prompt })));
				if (!id) return;
				const found = tasks.find((item) => item.id === id);
				if (!found) throw new Error(i18next.t('settings.cron.notFoundDescription'));
				const trigger = taskStart(found);
				setStored(found);
				setTools(found.toolsAllow ?? TASK_TOOLS.map((tool) => tool.id));
				setTask({
					id,
					text: found.prompt,
					...(trigger ? { trigger } : {}),
					...(found.model ? { model: found.model, ...(found.effort ? { effort: found.effort } : {}) } : {}),
					...(found.webhook ? { hook: found.webhook.token } : {}),
				});
			})
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)))
			.finally(() => setLoading(false));
	}, [id]);

	const save = async (): Promise<void> => {
		setSaving(true);
		setError('');
		try {
			const prompt = task.text.trim();
			const trigger = task.trigger ?? null;
			const model = task.model ?? null;
			const effort = (task.model && task.effort) || null;
			if (stored) {
				await window.tasks.update(stored.id, {
					name: stored.name === taskTitle(stored.prompt) ? taskTitle(prompt) : stored.name,
					prompt,
					toolsAllow: tools,
					catchUp: stored.catchUp,
					propose: stored.propose,
					model,
					effort,
					...(JSON.stringify(trigger) === JSON.stringify(taskStart(stored) ?? null) ? {} : { trigger }),
				});
				onClose(stored.id);
				return;
			}
			const made = await window.tasks.create({
				name: taskTitle(prompt),
				prompt,
				toolsAllow: tools,
				ceilings: { runTokens: Number(DEFAULT_RUN_TOKENS), monthMicros: Number(DEFAULT_MONTH_COST) * 1_000_000 },
				trigger,
				...(model ? { model, ...(effort ? { effort } : {}) } : {}),
			});
			onClose(made.id);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : t('settings.cron.form.saveError'));
			setSaving(false);
		}
	};

	const fields = (
		<>
			{!loading && (!id || stored) && (
				<>
					<div className="overflow-hidden rounded-xl bg-muted/50">
						<BotTaskRow main task={task} bots={bots} tasks={others} models={groups} onChange={setTask} />
					</div>
					<div className="overflow-hidden rounded-xl bg-muted/50">
						<BotRow icon={Wrench} title={t('settings.cron.form.tools')} hint={t('settings.cron.form.toolsDescription')}>
							<Picker
								label={t('settings.cron.form.tools')}
								groups={[
									{
										title: t('settings.cron.form.tools'),
										items: TASK_TOOLS.map((tool) => ({
											id: tool.id,
											label: t(`agentTools.names.${tool.name}`, { defaultValue: tool.name }),
											description: t(tool.id === 'search_web' ? 'agentTools.searchesWeb' : `agentTools.descriptions.${tool.id}`, { defaultValue: tool.description }),
										})),
									},
								]}
								selected={tools}
								onToggle={(ids, on) => setTools((current) => (on ? [...new Set([...current, ...ids])] : current.filter((tool) => !ids.includes(tool))))}
							/>
						</BotRow>
					</div>
				</>
			)}
			{error && (
				<p role="alert" className="px-3 text-sm text-destructive">
					{error}
				</p>
			)}
		</>
	);
	const saveButton = (
		<Button type="button" disabled={saving || loading || (id !== undefined && !stored) || !task.text.trim()} onClick={() => void save()}>
			{saving ? t('settings.cron.form.saving') : t('common.save')}
		</Button>
	);

	// A new task opens as a dialog, as a new bot does; an existing one is edited in its own page.
	if (!id)
		return (
			<Dialog open onOpenChange={(open) => !open && onClose()}>
				<DialogContent className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-xl">
					<DialogHeader>
						<DialogTitle>{t('settings.cron.form.newTitle')}</DialogTitle>
						<DialogDescription>{t('settings.cron.form.description')}</DialogDescription>
					</DialogHeader>
					<div className="-mx-4 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-1">{fields}</div>
					<DialogFooter>
						<DialogClose render={<Button variant="outline">{t('common.cancel')}</Button>} />
						{saveButton}
					</DialogFooter>
				</DialogContent>
			</Dialog>
		);
	return (
		<SettingsPageShell className="max-w-3xl p-4 sm:p-4">
			<SettingsPageHeader title={t('settings.cron.form.editTitle')} description={t('settings.cron.form.description')} />
			{fields}
			<div className="flex justify-end gap-2">
				<Button type="button" variant="outline" disabled={saving} onClick={() => onClose()}>
					{t('common.cancel')}
				</Button>
				{saveButton}
			</div>
		</SettingsPageShell>
	);
}
