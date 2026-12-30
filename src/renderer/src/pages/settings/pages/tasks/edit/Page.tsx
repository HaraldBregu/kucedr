import React, { useEffect, useState } from 'react';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Copy } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ModelProviderSelect, llmProviderGroups } from '@/components/model-provider-select';
import {
	SettingsField,
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../../components';
import { describeSchedule } from '../schedule';
import { DEFAULT_MONTH_COST, DEFAULT_RUN_TOKENS } from '../defaults';
import { TASK_TOOLS as TOOLS } from '../tools';
import { unfinished } from './unfinished';
import { hookUrl } from '@shared/hook';

const TaskEditPage: React.FC = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { taskId } = useParams<{ taskId: string }>();
	const id = taskId ? decodeURIComponent(taskId) : undefined;
	const [loaded, setLoaded] = useState<Record<string, unknown>>({});
	const [name, setName] = useState('');
	const [prompt, setPrompt] = useState('');
	const [cronExpression, setCronExpression] = useState('');
	const [toolsAllow, setToolsAllow] = useState<string[] | undefined>([]);
	const [catchUp, setCatchUp] = useState(false);
	const [propose, setPropose] = useState(false);
	const [watchOn, setWatchOn] = useState(false);
	const [watchFolder, setWatchFolder] = useState('');
	const [watchSuffix, setWatchSuffix] = useState('');
	const [watchQuiet, setWatchQuiet] = useState('');
	const [hookOn, setHookOn] = useState(false);
	const [hookPort, setHookPort] = useState<number | undefined>();
	const [hookToken, setHookToken] = useState('');
	const [queueText, setQueueText] = useState('');
	const [loadedQueue, setLoadedQueue] = useState<string | undefined>();
	const [queueTouched, setQueueTouched] = useState(false);
	const [retries, setRetries] = useState('');
	const [dead, setDead] = useState(0);
	const [clearDead, setClearDead] = useState(false);
	const [runTokens, setRunTokens] = useState(id ? '' : DEFAULT_RUN_TOKENS);
	const [monthCost, setMonthCost] = useState(id ? '' : DEFAULT_MONTH_COST);
	const [providerId, setProviderId] = useState('');
	const [modelId, setModelId] = useState('');
	const [loading, setLoading] = useState(id !== undefined);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!id) return;
		void window.tasks.webhookPort().then(setHookPort);
		void window.tasks
			.list()
			.then((tasks) => {
				const task = tasks.find((item) => item.id === id);
				if (!task) throw new Error(i18next.t('settings.cron.notFoundDescription'));
				setLoaded({
					name: task.name,
					prompt: task.prompt,
					cronExpression: task.cronExpression ?? '',
					toolsAllow: task.toolsAllow,
					catchUp: task.catchUp === true,
					propose: task.propose === true,
					ceilings: task.ceilings ?? {},
					model: task.model ?? null,
					fileTrigger: task.fileTrigger ?? null,
					skills: task.skills,
				});
				setName(task.name);
				setPrompt(task.prompt);
				setCronExpression(task.cronExpression ?? '');
				setToolsAllow(task.toolsAllow);
				setCatchUp(task.catchUp === true);
				setPropose(task.propose === true);
				setHookOn(Boolean(task.webhook));
				setWatchOn(Boolean(task.fileTrigger));
				setWatchFolder(task.fileTrigger?.folder ?? '');
				setWatchSuffix(task.fileTrigger?.suffix ?? '');
				setWatchQuiet(task.fileTrigger?.quietSeconds?.toString() ?? '');
				const queueLines = task.queue?.items.map((item) => item.text).join('\n');
				setQueueText(queueLines ?? '');
				setLoadedQueue(queueLines);
				setRetries(task.queue?.retries?.toString() ?? '');
				setDead(task.queue?.dead.length ?? 0);
				setProviderId(task.model?.providerId ?? '');
				setModelId(task.model?.modelId ?? '');
				setRunTokens(task.ceilings?.runTokens?.toString() ?? '');
				setMonthCost(
					task.ceilings?.monthMicros === undefined ? '' : String(task.ceilings.monthMicros / 1_000_000)
				);
			})
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)))
			.finally(() => setLoading(false));
	}, [id]);

	const hookRequest = async (action: () => Promise<void>): Promise<void> => {
		setError(null);
		try {
			await action();
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : t('settings.cron.form.saveError'));
		}
	};

	const save = async (): Promise<void> => {
		setSaving(true);
		setError(null);
		try {
			const ceilings = {
				...(runTokens.trim() ? { runTokens: Number(runTokens) } : {}),
				...(monthCost.trim() ? { monthMicros: Math.round(Number(monthCost) * 1_000_000) } : {}),
			};
			const model = providerId && modelId ? { providerId, modelId } : undefined;
			const stored = id
				? (await window.tasks.list()).find((item) => item.id === id)?.queue
				: undefined;
			const items = stored?.items.map((item) => item.text) ?? [];
			const queueOptions = { clearDead, ...(retries.trim() ? { retries: Number(retries) } : {}) };
			const queue = queueTouched
				? queueText.trim() || (stored && stored.dead.length > 0 && !clearDead)
					? { items: unfinished(queueText, loadedQueue ?? '', items.join('\n')), ...queueOptions }
					: null
				: stored && (clearDead || retries.trim() !== (stored.retries?.toString() ?? ''))
					? { items, ...queueOptions }
					: undefined;
			const fileTrigger = watchOn
				? {
						folder: watchFolder.trim(),
						...(watchSuffix.trim() ? { suffix: watchSuffix.trim() } : {}),
						...(watchQuiet.trim() ? { quietSeconds: Number(watchQuiet) } : {}),
					}
				: undefined;
			const request = { name, prompt, cronExpression, toolsAllow, catchUp, propose, ceilings, model, fileTrigger };
			// Only what was changed here: a setting changed elsewhere while the form was open stays.
			const changed = Object.fromEntries(
				Object.entries({ ...request, model: model ?? null, fileTrigger: fileTrigger ?? null }).filter(
					([key, value]) => JSON.stringify(value) !== JSON.stringify(loaded[key])
				)
			);
			const task = id
				? await window.tasks.update(id, { ...changed, queue })
				: await window.tasks.create({ ...request, queue: queue ?? undefined });
			navigate(`/settings/tasks/${encodeURIComponent(task.id)}/detail`);
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : t('settings.cron.form.saveError'));
			setSaving(false);
		}
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t(id ? 'settings.cron.form.editTitle' : 'settings.cron.form.newTitle')}
				description={t('settings.cron.form.description')}
			/>
			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}
			{loading ? (
				<SettingsPanel>
					<SettingsLoadingRows rows={3} />
				</SettingsPanel>
			) : (
				<form
					className="flex flex-col gap-6"
					onSubmit={(event) => {
						event.preventDefault();
						if (!saving) void save();
					}}
				>
					<fieldset disabled={saving} className="flex min-w-0 flex-col gap-6">
						<Card size="sm" className="grid gap-4 p-4!">
							<SettingsField id="task-name" label={t('settings.cron.form.name')}>
								<Input
									id="task-name"
									required
									autoFocus
									value={name}
									onChange={(event) => setName(event.target.value)}
								/>
							</SettingsField>
							<SettingsField id="task-prompt" label={t('settings.cron.form.instructions')}>
								<Textarea
									id="task-prompt"
									required
									className="min-h-28"
									placeholder={t('settings.cron.form.instructionsPlaceholder')}
									value={prompt}
									onChange={(event) => setPrompt(event.target.value)}
								/>
							</SettingsField>
							<SettingsField
								id="task-schedule"
								label={t('settings.cron.form.schedule')}
								description={t('settings.cron.form.scheduleHint')}
							>
								<Input
									id="task-schedule"
									spellCheck={false}
									placeholder="0 9 * * *"
									aria-describedby="task-schedule-description task-schedule-words"
									value={cronExpression}
									onChange={(event) => setCronExpression(event.target.value)}
								/>
								<p id="task-schedule-words" className="text-xs leading-4 text-foreground">
									{describeSchedule(cronExpression.trim(), t)}
								</p>
							</SettingsField>
						</Card>
						<SettingsSection
							title={t('settings.cron.form.model')}
							description={t('settings.cron.form.modelDescription')}
						>
							<Card size="sm" className="grid gap-4 p-4!">
								<ModelProviderSelect
									idPrefix="task-model"
									providerGroups={llmProviderGroups()}
									providerId={providerId}
									modelId={modelId}
									showFieldLabel={false}
									labels={{
										label: t('settings.cron.form.model'),
										placeholder: t('settings.cron.form.modelDefault'),
									}}
									onChange={(nextProviderId, nextModelId) => {
										setProviderId(nextProviderId);
										setModelId(nextModelId);
									}}
								/>
								{modelId && (
									<div>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => {
												setProviderId('');
												setModelId('');
											}}
										>
											{t('settings.cron.form.modelClear')}
										</Button>
									</div>
								)}
							</Card>
						</SettingsSection>
						<SettingsPanel>
							<SettingsRow
								title={t('settings.cron.form.catchUp')}
								description={t('settings.cron.form.catchUpDescription')}
								actions={
									<Switch
										aria-label={t('settings.cron.form.catchUp')}
										checked={catchUp}
										onCheckedChange={setCatchUp}
									/>
								}
							/>
						</SettingsPanel>
						<SettingsPanel>
							<SettingsRow
								title={t('settings.cron.proposal.label')}
								description={t('settings.cron.proposal.description')}
								actions={
									<Switch
										aria-label={t('settings.cron.proposal.label')}
										checked={propose}
										onCheckedChange={setPropose}
									/>
								}
							/>
						</SettingsPanel>
						<SettingsSection title={t('settings.cron.watch.title')}>
							<Card size="sm" className="grid gap-4 p-4!">
								<SettingsRow
									title={t('settings.cron.watch.label')}
									description={t('settings.cron.watch.description')}
									actions={
										<Switch
											aria-label={t('settings.cron.watch.label')}
											checked={watchOn}
											onCheckedChange={setWatchOn}
										/>
									}
								/>
								{watchOn && (
									<>
										<SettingsField
											id="task-watch-folder"
											label={t('settings.cron.watch.folderLabel')}
											description={t('settings.cron.watch.folderHint')}
										>
											<Input
												id="task-watch-folder"
												value={watchFolder}
												onChange={(event) => setWatchFolder(event.target.value)}
											/>
										</SettingsField>
										<SettingsField
											id="task-watch-suffix"
											label={t('settings.cron.watch.suffixLabel')}
											description={t('settings.cron.watch.suffixHint')}
										>
											<Input
												id="task-watch-suffix"
												placeholder=".md"
												value={watchSuffix}
												onChange={(event) => setWatchSuffix(event.target.value)}
											/>
										</SettingsField>
										<SettingsField
											id="task-watch-quiet"
											label={t('settings.cron.watch.quietLabel')}
											description={t('settings.cron.watch.quietHint')}
										>
											<Input
												id="task-watch-quiet"
												type="number"
												min={5}
												max={3600}
												step={1}
												placeholder="30"
												value={watchQuiet}
												onChange={(event) => setWatchQuiet(event.target.value)}
											/>
										</SettingsField>
									</>
								)}
							</Card>
						</SettingsSection>
						{id && (
							<SettingsSection title={t('settings.cron.hook.title')}>
								<Card size="sm" className="grid gap-4 p-4!">
									<SettingsRow
										title={t('settings.cron.hook.label')}
										description={t('settings.cron.hook.description')}
										actions={
											<div className="flex gap-2">
												<Button
													type="button"
													variant="outline"
													size="sm"
													onClick={() =>
														void hookRequest(async () => {
															const created = await window.tasks.webhookGenerate(id);
															setHookToken(created.token);
															setHookPort(created.port);
															setHookOn(true);
														})
													}
												>
													{t(hookOn ? 'settings.cron.hook.regenerate' : 'settings.cron.hook.generate')}
												</Button>
												{hookOn && (
													<Button
														type="button"
														variant="outline"
														size="sm"
														onClick={() =>
															void hookRequest(async () => {
																await window.tasks.webhookRemove(id);
																setHookToken('');
																setHookOn(false);
															})
														}
													>
														{t('settings.cron.hook.remove')}
													</Button>
												)}
											</div>
										}
									/>
									{hookOn && (
										<SettingsField
											id="task-hook-url"
											label={t('settings.cron.hook.urlLabel')}
											description={t(
												hookPort === undefined ? 'settings.cron.hook.stopped' : 'settings.cron.hook.urlHint'
											)}
										>
											<Input
												id="task-hook-url"
												readOnly
												value={hookPort === undefined ? '' : hookUrl(hookPort, id)}
											/>
										</SettingsField>
									)}
									{hookToken && (
										<SettingsField
											id="task-hook-token"
											label={t('settings.cron.hook.tokenLabel')}
											description={t('settings.cron.hook.tokenHint')}
										>
											<div className="flex gap-2">
												<Input id="task-hook-token" readOnly value={hookToken} />
												<Button
													type="button"
													variant="outline"
													size="icon"
													aria-label={t('settings.cron.hook.copy')}
													onClick={() => void navigator.clipboard.writeText(hookToken)}
												>
													<Copy />
												</Button>
											</div>
										</SettingsField>
									)}
								</Card>
							</SettingsSection>
						)}
						<SettingsSection title={t('settings.cron.queue.title')}>
							<Card size="sm" className="grid gap-4 p-4!">
								<SettingsField
									id="task-queue"
									label={t('settings.cron.queue.label')}
									description={t(
										loadedQueue === '' && !queueTouched ? 'settings.cron.queue.empty' : 'settings.cron.queue.hint'
									)}
								>
									<Textarea
										id="task-queue"
										className="min-h-24"
										value={queueText}
										onChange={(event) => {
											setQueueText(event.target.value);
											setQueueTouched(true);
										}}
									/>
								</SettingsField>
								<SettingsField
									id="task-retries"
									label={t('settings.cron.queue.retriesLabel')}
									description={t('settings.cron.queue.retriesHint')}
								>
									<Input
										id="task-retries"
										type="number"
										min={0}
										max={5}
										step={1}
										placeholder="2"
										value={retries}
										onChange={(event) => setRetries(event.target.value)}
									/>
								</SettingsField>
								{dead > 0 && (
									<label className="flex items-center gap-2 text-xs">
										<Checkbox
											checked={clearDead}
											onCheckedChange={(checked) => setClearDead(checked === true)}
										/>
										{t('settings.cron.queue.clearDead')}
									</label>
								)}
							</Card>
						</SettingsSection>
						<SettingsSection title={t('settings.cron.ceilings.title')}>
							<Card size="sm" className="grid gap-4 p-4!">
								<SettingsField
									id="task-run-tokens"
									label={t('settings.cron.ceilings.runTokensLabel')}
									description={t('settings.cron.ceilings.runTokensHint')}
								>
									<Input
										id="task-run-tokens"
										type="number"
										min={1}
										step={1}
										value={runTokens}
										onChange={(event) => setRunTokens(event.target.value)}
									/>
								</SettingsField>
								<SettingsField
									id="task-month-cost"
									label={t('settings.cron.ceilings.monthCostLabel')}
									description={t('settings.cron.ceilings.monthCostHint')}
								>
									<Input
										id="task-month-cost"
										type="number"
										min={0.01}
										step={0.01}
										value={monthCost}
										onChange={(event) => setMonthCost(event.target.value)}
									/>
								</SettingsField>
							</Card>
						</SettingsSection>
						<SettingsSection
							title={t('settings.cron.form.tools')}
							description={t('settings.cron.form.toolsDescription')}
						>
							<SettingsPanel>
								{TOOLS.filter((tool) => tool.id !== 'skill' || !loaded.skills).map((tool) => (
									<SettingsRow
										key={tool.id}
										icon={tool.icon}
										title={t(`agentTools.names.${tool.name}`, { defaultValue: tool.name })}
										description={t(tool.id === 'search_web' ? 'agentTools.searchesWeb' : `agentTools.descriptions.${tool.id}`, { defaultValue: tool.description })}
										actionClassName="w-auto justify-end"
										actions={
											<Checkbox
												aria-label={t(`agentTools.names.${tool.name}`, { defaultValue: tool.name })}
												checked={toolsAllow?.includes(tool.id) ?? true}
												onCheckedChange={(checked) =>
													setToolsAllow((current = TOOLS.map((item) => item.id)) =>
														checked
															? [...current, tool.id]
															: current.filter((item) => item !== tool.id)
													)
												}
											/>
										}
									/>
								))}
							</SettingsPanel>
						</SettingsSection>
					</fieldset>
					<div className="flex justify-end gap-2">
						<Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => navigate(-1)}>
							{t('common.cancel')}
						</Button>
						<Button type="submit" size="sm" disabled={saving || !name.trim() || !prompt.trim()}>
							{saving ? t('settings.cron.form.saving') : t('common.save')}
						</Button>
					</div>
				</form>
			)}
		</SettingsPageShell>
	);
};

export default TaskEditPage;
