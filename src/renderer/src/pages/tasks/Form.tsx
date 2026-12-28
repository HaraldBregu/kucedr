import { useEffect, useEffectEvent, useRef, useState, type ReactElement } from 'react';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';
import type { Bot, BotTaskInput } from '@shared/bot';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { Task } from '@/hooks/tasks';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { Picker } from '@/pages/home/bots/Picker';
import { BotTaskRow } from '@/pages/home/bots/Task';
import { modelGroups, type ModelGroup } from '@/pages/home/groups';
import { SettingsPanel, SettingsRow, SettingsSection } from '@/pages/settings/components';
import { DEFAULT_MONTH_COST, DEFAULT_RUN_TOKENS } from '@/pages/settings/pages/tasks/defaults';
import { TASK_TOOLS } from '@/pages/settings/pages/tasks/tools';
import { taskStart } from './start';
import { taskTitle } from './title';

// Every setting of a background task. A new one opens as a dialog with Save, as a new bot does; an existing one sits in its
// page and saves itself 400 ms after each change.
export default function TaskForm({ id, onClose }: { readonly id?: string; readonly onClose?: (id?: string) => void }): ReactElement {
	const { t } = useTranslation();
	const [name, setName] = useState('');
	const [task, setTask] = useState<BotTaskInput>({ text: '' });
	const [tools, setTools] = useState<string[]>([]);
	const [runTokens, setRunTokens] = useState(id ? '' : DEFAULT_RUN_TOKENS);
	const [monthCost, setMonthCost] = useState(id ? '' : DEFAULT_MONTH_COST);
	const [stored, setStored] = useState<Task>();
	const [others, setOthers] = useState<BotTaskInput[]>([]);
	const [bots, setBots] = useState<Bot[]>([]);
	const [groups, setGroups] = useState<ModelGroup[]>([]);
	const [loading, setLoading] = useState(id !== undefined);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	const [changed, setChanged] = useState(0);
	const pending = useRef(false);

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
				setName(found.name);
				setTools(found.toolsAllow ?? TASK_TOOLS.map((tool) => tool.id));
				setRunTokens(found.ceilings?.runTokens?.toString() ?? '');
				setMonthCost(found.ceilings?.monthMicros === undefined ? '' : String(found.ceilings.monthMicros / 1_000_000));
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
		pending.current = false;
		const prompt = task.text.trim();
		if (stored && !prompt) return;
		setSaving(true);
		setError('');
		const trigger = task.trigger ?? null;
		const model = task.model ?? null;
		const effort = (task.model && task.effort) || null;
		const ceilings = {
			...(runTokens.trim() ? { runTokens: Number(runTokens) } : {}),
			...(monthCost.trim() ? { monthMicros: Math.round(Number(monthCost) * 1_000_000) } : {}),
		};
		try {
			if (stored) {
				const saved = await window.tasks.update(stored.id, {
					name: name.trim() || taskTitle(prompt),
					prompt,
					toolsAllow: tools,
					ceilings,
					model,
					effort,
					...(JSON.stringify(trigger) === JSON.stringify(taskStart(stored) ?? null) ? {} : { trigger }),
				});
				setStored({ ...stored, ...saved });
				return;
			}
			const made = await window.tasks.create({
				name: name.trim() || taskTitle(prompt),
				prompt,
				toolsAllow: tools,
				ceilings,
				trigger,
				...(model ? { model, ...(effort ? { effort } : {}) } : {}),
			});
			onClose?.(made.id);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : t('settings.cron.form.saveError'));
		} finally {
			setSaving(false);
		}
	};

	// An existing task saves 400 ms after the last change, and at once when its page closes.
	const persist = useEffectEvent(() => void save());
	useEffect(() => {
		if (!changed) return;
		const timer = setTimeout(() => persist(), 400);
		return () => clearTimeout(timer);
	}, [changed]);
	useEffect(
		() => () => {
			if (pending.current) persist();
		},
		[]
	);
	const edit =
		<T,>(set: (value: T) => void) =>
		(value: T): void => {
			set(value);
			if (!id) return;
			pending.current = true;
			setChanged((count) => count + 1);
		};

	const ready = !loading && (!id || stored);
	const fields = ready && (
		<>
			<SettingsPanel>
				<SettingsRow
					title={t('settings.cron.form.name')}
					actions={
						<Input
							aria-label={t('settings.cron.form.name')}
							className="w-56"
							value={name}
							placeholder={taskTitle(task.text)}
							onChange={(event) => edit(setName)(event.target.value)}
						/>
					}
				/>
			</SettingsPanel>
			<SettingsPanel>
				<BotTaskRow main task={task} bots={bots} tasks={others} models={groups} onChange={edit(setTask)} />
			</SettingsPanel>
			<SettingsPanel>
				<SettingsRow
					title={t('settings.cron.form.tools')}
					description={t('settings.cron.form.toolsDescription')}
					actions={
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
							onToggle={(ids, on) => edit(setTools)(on ? [...new Set([...tools, ...ids])] : tools.filter((tool) => !ids.includes(tool)))}
						/>
					}
				/>
			</SettingsPanel>
			<SettingsSection title={t('settings.cron.ceilings.title')}>
				<SettingsPanel>
					<SettingsRow
						title={t('settings.cron.ceilings.runTokensLabel')}
						description={t('settings.cron.ceilings.runTokensHint')}
						actions={
							<Input
								aria-label={t('settings.cron.ceilings.runTokensLabel')}
								className="w-32"
								type="number"
								min={1}
								step={1}
								value={runTokens}
								onChange={(event) => edit(setRunTokens)(event.target.value)}
							/>
						}
					/>
					<SettingsRow
						title={t('settings.cron.ceilings.monthCostLabel')}
						description={t('settings.cron.ceilings.monthCostHint')}
						actions={
							<Input
								aria-label={t('settings.cron.ceilings.monthCostLabel')}
								className="w-32"
								type="number"
								min={0.01}
								step={0.01}
								value={monthCost}
								onChange={(event) => edit(setMonthCost)(event.target.value)}
							/>
						}
					/>
				</SettingsPanel>
			</SettingsSection>
		</>
	);
	const problem = error && (
		<p role="alert" className="px-3 text-sm text-destructive">
			{error}
		</p>
	);

	if (id)
		return (
			<>
				{fields}
				{problem}
			</>
		);
	return (
		<Dialog open onOpenChange={(open) => !open && onClose?.()}>
			<DialogContent className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{t('settings.cron.form.newTitle')}</DialogTitle>
					<DialogDescription>{t('settings.cron.form.description')}</DialogDescription>
				</DialogHeader>
				<div className="-mx-4 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-1">
					{fields}
					{problem}
				</div>
				<DialogFooter>
					<DialogClose render={<Button variant="outline">{t('common.cancel')}</Button>} />
					<Button type="button" disabled={saving || !task.text.trim()} onClick={() => void save()}>
						{saving ? t('settings.cron.form.saving') : t('common.save')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
