import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactElement, type ReactNode } from 'react';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';
import { X } from '@kucedr/icons';
import type { Bot, BotTaskInput } from '@shared/bot';
import { taskTriggers } from '@shared/triggers/list';
import { withTriggers } from '@shared/triggers/set';
import type { SkillInfo } from '@shared/skills_types';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { loadable } from '@/lib/loadable';
import { providerIdsFor, providerModels } from '@/lib/providers';
import { Picker, type PickerGroup } from '@/pages/home/bots/Picker';
import { useAgents } from '@/pages/home/bots/agents';
import { mcpGroups } from '@/pages/home/bots/servers';
import { BotRow } from '@/pages/home/bots/Row';
import { BotSection } from '@/pages/home/bots/Section';
import { BotTaskRow } from '@/pages/home/bots/Task';
import { modelGroups, type ModelGroup } from '@/pages/home/groups';
import { SettingsSection } from '@/pages/settings/components';
import { DEFAULT_MONTH_COST, DEFAULT_RUN_TOKENS } from '@/pages/settings/pages/tasks/defaults';
import { TASK_TOOLS } from '@/pages/settings/pages/tasks/tools';
import { taskSettings, type SavedTask } from './settings';
import { taskTitle } from './title';

const toolIds = (groups: readonly PickerGroup[]): string[] => groups.flatMap((group) => group.items.map((item) => item.id));

// Every setting of a background task. A new one opens as a dialog with Save, as a new bot does; an existing one sits in its
// page, each group folded until opened, and saves itself 400 ms after each change. Spent leads the ceilings on its page; latest is
// the task as it is now, which another window or the assistant can change while its page is open;
// onShown is told the version of it on screen, or nothing while the user has changes that are not saved.
export default function TaskForm({
	id,
	latest,
	spent,
	onShown,
	onClose,
}: {
	readonly id?: string;
	readonly latest?: SavedTask;
	readonly spent?: ReactNode;
	readonly onShown?: (version: string) => void;
	readonly onClose?: (id?: string) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [name, setName] = useState('');
	const [task, setTask] = useState<BotTaskInput>({ text: '' });
	const [tools, setTools] = useState<string[]>([]);
	// The skills it may load; undefined is every skill, as on a task saved before skills could be picked.
	const [skills, setSkills] = useState<string[] | undefined>(id ? undefined : []);
	// The MCP tools it may use; undefined is every one, as on a task saved before its tools could be picked.
	const [mcp, setMcp] = useState<string[] | undefined>(id ? undefined : []);
	// The folder the task works in; empty is the workspace files.
	const [folder, setFolder] = useState('');
	const [propose, setPropose] = useState(false);
	const [installed, setInstalled] = useState<SkillInfo[]>([]);
	const [servers, setServers] = useState<PickerGroup[]>([]);
	const [runTokens, setRunTokens] = useState(id ? '' : DEFAULT_RUN_TOKENS);
	const [monthCost, setMonthCost] = useState(id ? '' : DEFAULT_MONTH_COST);
	const [stored, setStored] = useState<SavedTask>();
	// The settings as they were loaded or last saved: only one that differs from them is the user's, and only that is saved.
	const kept = useRef<Partial<ReturnType<typeof taskSettings>>>({});
	const [others, setOthers] = useState<BotTaskInput[]>([]);
	const [bots, setBots] = useState<Bot[]>([]);
	const [groups, setGroups] = useState<ModelGroup[]>([]);
	const [loading, setLoading] = useState(id !== undefined);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	const [changed, setChanged] = useState(0);
	const pending = useRef(false);
	const [asked, setAsked] = useState(0);
	const { agents, loading: listing } = useAgents(true, asked ? undefined : '', asked);
	const ask = (): void => setAsked((count) => (count && listing ? count : count + 1));
	const show = useCallback((found: SavedTask): void => {
		const settings = taskSettings(found);
		const { ceilings, model, effort, harness, trigger } = settings;
		kept.current = settings;
		setStored(found);
		setName(settings.name);
		setTools(settings.toolsAllow);
		setSkills(settings.skills);
		setMcp(settings.mcp);
		setFolder(settings.folder ?? '');
		setPropose(settings.propose);
		setRunTokens(ceilings.runTokens?.toString() ?? '');
		setMonthCost(ceilings.monthMicros === undefined ? '' : String(ceilings.monthMicros / 1_000_000));
		setTask(withTriggers<BotTaskInput>({
			id: found.id,
			text: settings.prompt,
			...(harness ? { harness } : model ? { model, ...(effort ? { effort } : {}) } : {}),
			...(found.webhook ? { hook: found.webhook.token } : {}),
		}, trigger));
	}, []);

	useEffect(() => {
		void window.bots
			.list()
			.then(setBots)
			.catch(() => undefined);
		void window.skills
			.list()
			.then((items) => setInstalled(loadable(items).filter((skill, index, all) => all.findIndex((other) => other.name === skill.name) === index)))
			.catch(() => setInstalled([]));
		void mcpGroups()
			.then(setServers)
			.catch(() => setServers([]));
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
				show(found);
			})
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)))
			.finally(() => setLoading(false));
	}, [id, show]);

	const save = async (): Promise<void> => {
		pending.current = false;
		const prompt = task.text.trim() || (kept.current.prompt ?? '');
		setSaving(true);
		setError('');
		const trigger = taskTriggers(task);
		const model = task.model ?? null;
		const harness = task.harness ?? null;
		const effort = (task.model && task.effort) || null;
		const ceilings = {
			...(runTokens.trim() ? { runTokens: Number(runTokens) } : {}),
			...(monthCost.trim() ? { monthMicros: Math.round(Number(monthCost) * 1_000_000) } : {}),
		};
		try {
			if (stored) {
				// A pick of tools counts for the MCP tools too, so an old task that has all of them names them from then on.
				const every = !mcp && JSON.stringify(tools) !== JSON.stringify(kept.current.toolsAllow) ? toolIds(servers.length > 0 ? servers : await mcpGroups()) : mcp;
				if (every !== mcp) setMcp((current) => current ?? every);
				const settings = { name: name.trim() || taskTitle(prompt), prompt, toolsAllow: tools, skills, mcp: every, folder: folder || null, propose, ceilings, model, effort, harness, trigger };
				const keys = Object.keys(settings) as (keyof typeof settings)[];
				const last = kept.current;
				const changed = keys.filter((key) => JSON.stringify(settings[key]) !== JSON.stringify(last[key]));
				if (!changed.length) {
					if (latest && latest.updatedAt > stored.updatedAt) show(latest);
					else setStored({ ...stored });
					return;
				}
				const own = Object.fromEntries(changed.map((key) => [key, settings[key]]));
				kept.current = { ...last, ...own };
				const saved = await window.tasks.update(stored.id, own).catch((reason: unknown) => {
					kept.current = { ...kept.current, ...Object.fromEntries(changed.map((key) => [key, last[key]])) };
					throw reason;
				});
				const before = taskSettings(stored);
				const after = taskSettings(saved);
				// A setting not sent from here that is another one now was changed elsewhere meanwhile.
				const elsewhere = keys.some((key) => !changed.includes(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]));
				if (!elsewhere) {
					setStored(saved);
					setTask((current) => ({ ...current, hook: saved.webhook?.token }));
				} else if (!pending.current) show(saved);
				return;
			}
			const made = await window.tasks.create({
				name: name.trim() || taskTitle(prompt),
				prompt,
				toolsAllow: tools,
				skills: skills ?? [],
				mcp: mcp ?? [],
				...(folder ? { folder } : {}),
				propose,
				ceilings,
				trigger,
				...(model ? { model, ...(effort ? { effort } : {}) } : {}),
				...(harness ? { harness } : {}),
			});
			onClose?.(made.id);
		} catch (caught) {
			if (id) pending.current = true;
			setError(caught instanceof Error ? caught.message : t('settings.cron.form.saveError'));
		} finally {
			setSaving(false);
		}
	};

	// Approve on the page approves the version told here, so it is one whose every setting is on screen.
	const tell = useEffectEvent((): void => {
		if (stored && !pending.current && task.text.trim()) onShown?.(stored.updatedAt);
	});
	useEffect(() => tell(), [stored]);

	// An existing task saves 400 ms after the last change, and at once when its page or the window closes.
	const persist = useEffectEvent(() => void save());
	useEffect(() => {
		if (!changed) return;
		const timer = setTimeout(() => persist(), 400);
		return () => clearTimeout(timer);
	}, [changed]);
	useEffect(() => {
		const leave = (): void => {
			if (pending.current) persist();
		};
		window.addEventListener('beforeunload', leave);
		return () => {
			window.removeEventListener('beforeunload', leave);
			leave();
		};
	}, []);
	const refresh = useEffectEvent((next: SavedTask): void => {
		if (stored && !saving && !pending.current && next.updatedAt > stored.updatedAt) show(next);
	});
	useEffect(() => {
		if (latest) refresh(latest);
	}, [latest, saving, stored]);
	const edit =
		<T,>(set: (value: T) => void) =>
		(value: T): void => {
			set(value);
			if (!id) return;
			pending.current = true;
			onShown?.('');
			setChanged((count) => count + 1);
		};

	const ready = !loading && (!id || stored);
	const group = (key: string, title: string, body: ReactNode, hideTitle = false): ReactElement =>
		id ? (
			<BotSection id={`task-${key}`} bare closed title={title}>
				{body}
			</BotSection>
		) : (
			<SettingsSection title={title} hideTitle={hideTitle}>
				{body}
			</SettingsSection>
		);
	const fields = ready && (
		<>
			{group(
				'task',
				t('settings.cron.form.sectionTask', 'Task'),
				<div>
					<BotRow title={t('settings.cron.form.name')} below>
						<Input
							aria-label={t('settings.cron.form.name')}
							className="w-full"
							value={name}
							placeholder={taskTitle(task.text)}
							onChange={(event) => edit(setName)(event.target.value)}
						/>
					</BotRow>
					<BotTaskRow
						main
						task={task}
						folder={folder || undefined}
						bots={bots}
						tasks={others}
						agents={agents.filter((agent) => agent.models.length > 0 || agent.id === task.harness?.id)}
						models={groups}
						onPick={ask}
						onChange={edit(setTask)}
					/>
					<BotRow title={t('settings.cron.form.folder')} hint={t('settings.cron.form.folderDescription')}>
						<div className="flex min-w-0 items-center gap-1">
							<Button
								type="button"
								variant="ghost"
								size="sm"
								title={folder || undefined}
								className="min-w-0 max-w-56 font-normal text-muted-foreground"
								onClick={() =>
									void window.bots
										.directory()
										.then((picked) => picked && edit(setFolder)(picked))
										.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
								}
							>
								<span className="truncate">{folder ? (folder.split(/[\\/]/).filter(Boolean).pop() ?? folder) : t('settings.cron.form.folderWorkspace')}</span>
							</Button>
							{folder && (
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t('settings.cron.form.folderClear')}
									title={t('settings.cron.form.folderClear')}
									onClick={() => edit(setFolder)('')}
								>
									<X />
								</Button>
							)}
						</div>
					</BotRow>
					<BotRow title={t('settings.cron.proposal.label')} hint={t('settings.cron.proposal.description')}>
						<Switch aria-label={t('settings.cron.proposal.label')} checked={propose} onCheckedChange={edit(setPropose)} />
					</BotRow>
				</div>,
				true
			)}
			{group(
				'tools',
				t('settings.cron.form.sectionTools', 'Skills and tools'),
				<div>
					<BotRow title={t('settings.cron.form.skills')} hint={t('settings.cron.form.skillsDescription')}>
						<Picker
							label={t('settings.cron.form.skills')}
							search={8}
							groups={[{ title: t('settings.cron.form.skills'), items: installed.map((skill) => ({ id: skill.name, label: skill.name, description: skill.description })) }]}
							selected={skills ?? installed.map((skill) => skill.name)}
							onToggle={(names, on) => {
								const current = skills ?? installed.map((skill) => skill.name);
								edit(setSkills)(on ? [...new Set([...current, ...names])] : current.filter((name) => !names.includes(name)));
							}}
						/>
					</BotRow>
					<BotRow title={t('settings.cron.form.tools')} hint={t('settings.cron.form.toolsDescription')}>
						<Picker
							label={t('settings.cron.form.tools')}
							groups={[
								{
									title: t('settings.cron.form.tools'),
									items: TASK_TOOLS.filter((tool) => tool.id !== 'skill').map((tool) => ({
										id: tool.id,
										label: t(`agentTools.names.${tool.name}`, { defaultValue: tool.name }),
										description: t(tool.id === 'search_web' ? 'agentTools.searchesWeb' : `agentTools.descriptions.${tool.id}`, { defaultValue: tool.description }),
									})),
								},
							]}
							selected={tools}
							onToggle={(ids, on) => edit(setTools)(on ? [...new Set([...tools, ...ids])] : tools.filter((tool) => !ids.includes(tool)))}
						/>
					</BotRow>
					{servers.length > 0 && (
						<BotRow title={t('settings.cron.form.mcp')} hint={t('settings.cron.form.mcpDescription')}>
							<Picker
								label={t('settings.cron.form.mcp')}
								groups={servers}
								selected={mcp ?? toolIds(servers)}
								onToggle={(ids, on) => edit(setMcp)(on ? [...new Set([...(mcp ?? toolIds(servers)), ...ids])] : (mcp ?? toolIds(servers)).filter((tool) => !ids.includes(tool)))}
							/>
						</BotRow>
					)}
				</div>
			)}
			{group(
				'ceilings',
				t('settings.cron.ceilings.title'),
				<div>
					{spent}
					{task.harness ? (
						<p className="px-3 py-2 text-xs text-muted-foreground">{t('settings.cron.ceilings.harness')}</p>
					) : (
						<>
							<BotRow title={t('settings.cron.ceilings.runTokensLabel')} hint={t('settings.cron.ceilings.runTokensHint')}>
								<Input
									aria-label={t('settings.cron.ceilings.runTokensLabel')}
									className="w-32"
									type="number"
									min={1}
									step={1}
									value={runTokens}
									onChange={(event) => edit(setRunTokens)(event.target.value)}
								/>
							</BotRow>
							<BotRow title={t('settings.cron.ceilings.monthCostLabel')} hint={t('settings.cron.ceilings.monthCostHint')}>
								<Input
									aria-label={t('settings.cron.ceilings.monthCostLabel')}
									className="w-32"
									type="number"
									min={0.01}
									step={0.01}
									value={monthCost}
									onChange={(event) => edit(setMonthCost)(event.target.value)}
								/>
							</BotRow>
						</>
					)}
				</div>
			)}
		</>
	);
	const notice = error || (stored && !task.text.trim() ? t('settings.cron.form.promptMissing') : '');
	const problem = notice && (
		<p role="alert" className="px-3 text-sm text-destructive">
			{notice}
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
