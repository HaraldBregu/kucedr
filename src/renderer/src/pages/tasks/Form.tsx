import { useEffect, useEffectEvent, useRef, useState, type ReactElement, type ReactNode } from 'react';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';
import { X } from '@kucedr/icons';
import type { Bot, BotTaskInput } from '@shared/bot';
import type { SkillInfo } from '@shared/skills_types';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { Task } from '@/hooks/tasks';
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
import { taskStart } from './start';
import { taskTitle } from './title';

const ALL_TOOLS = TASK_TOOLS.map((tool) => tool.id);
const toolIds = (groups: readonly PickerGroup[]): string[] => groups.flatMap((group) => group.items.map((item) => item.id));

// Every setting of a background task. A new one opens as a dialog with Save, as a new bot does; an existing one sits in its
// page, each group folded until opened, and saves itself 400 ms after each change. Spent leads the ceilings on its page.
// version: the updatedAt of the task as it is stored now; a newer one loads again. onShown is told the one on screen.
export default function TaskForm({
	id,
	version,
	spent,
	onShown,
	onClose,
}: {
	readonly id?: string;
	readonly version?: string;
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
	// Its MCP tools; undefined is every one, as on a task saved before tools could be picked.
	const [mcp, setMcp] = useState<string[] | undefined>(id ? undefined : []);
	// The folder the task works in; empty is the workspace files.
	const [folder, setFolder] = useState('');
	const [propose, setPropose] = useState(false);
	const [installed, setInstalled] = useState<SkillInfo[]>([]);
	const [servers, setServers] = useState<PickerGroup[]>([]);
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
	const [asked, setAsked] = useState(0);
	const { agents, loading: listing } = useAgents(true, asked ? undefined : '', asked);
	const ask = (): void => setAsked((count) => (count && listing ? count : count + 1));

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
	}, []);

	// A task the assistant changed while its page is open loads again, unless the user has edits that are not saved.
	useEffect(() => {
		if (saving || pending.current || (stored && (!version || version <= stored.updatedAt))) return;
		let live = true;
		void window.tasks
			.status()
			.then((tasks) => {
				if (!live || pending.current) return;
				setOthers(tasks.filter((item) => item.id !== id).map((item) => ({ id: item.id, text: item.prompt })));
				if (!id) return;
				const found = tasks.find((item) => item.id === id);
				if (!found) throw new Error(i18next.t('settings.cron.notFoundDescription'));
				const trigger = taskStart(found);
				setStored(found);
				setName(found.name);
				setTools(found.toolsAllow ?? ALL_TOOLS);
				setSkills(found.skills ?? (found.toolsAllow && !found.toolsAllow.includes('skill') ? [] : undefined));
				setMcp(found.mcp ?? (found.toolsAllow ? [] : undefined));
				setFolder(found.folder ?? '');
				setPropose(found.propose === true);
				setRunTokens(found.ceilings?.runTokens?.toString() ?? '');
				setMonthCost(found.ceilings?.monthMicros === undefined ? '' : String(found.ceilings.monthMicros / 1_000_000));
				setTask({
					id,
					text: found.prompt,
					...(trigger ? { trigger } : {}),
					...(found.harness ? { harness: found.harness } : found.model ? { model: found.model, ...(found.effort ? { effort: found.effort } : {}) } : {}),
					...(found.webhook ? { hook: found.webhook.token } : {}),
				});
			})
			.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)))
			.finally(() => setLoading(false));
		return () => {
			live = false;
		};
	}, [id, version, stored, saving, changed]);
	useEffect(() => {
		if (stored && !pending.current) onShown?.(stored.updatedAt);
	}, [stored, onShown]);

	const save = async (): Promise<void> => {
		pending.current = false;
		const prompt = task.text.trim();
		if (stored && !prompt) {
			pending.current = true;
			return;
		}
		setSaving(true);
		setError('');
		const trigger = task.trigger ?? null;
		const model = task.model ?? null;
		const harness = task.harness ?? null;
		const effort = (task.model && task.effort) || null;
		const ceilings = {
			...(runTokens.trim() ? { runTokens: Number(runTokens) } : {}),
			...(monthCost.trim() ? { monthMicros: Math.round(Number(monthCost) * 1_000_000) } : {}),
		};
		try {
			if (stored) {
				const picked = stored.toolsAllow || tools.join() !== ALL_TOOLS.join();
				const request = {
					name: name.trim() || taskTitle(prompt),
					prompt,
					...(picked ? { toolsAllow: tools } : {}),
					...(skills ? { skills } : {}),
					...(mcp ? { mcp } : picked ? { mcp: toolIds(await mcpGroups()) } : {}),
					...(folder === (stored.folder ?? '') ? {} : { folder: folder || null }),
					propose,
					ceilings,
					model,
					effort,
					harness,
					...(JSON.stringify(trigger) === JSON.stringify(taskStart(stored) ?? null) ? {} : { trigger }),
				};
				const saved = await window.tasks.update(stored.id, request);
				// What was not sent and changed meanwhile is not on screen: the older version stays, so the task loads again.
				const unseen =
					(!skills && saved.skills) ||
					(!('toolsAllow' in request) && saved.toolsAllow) ||
					(!('mcp' in request) && saved.mcp) ||
					(!('folder' in request) && saved.folder !== stored.folder) ||
					(!('trigger' in request) && JSON.stringify(taskStart(saved)) !== JSON.stringify(taskStart(stored)));
				const { spend, running, nextRun, held } = stored;
				setStored({ ...saved, ...(unseen ? { updatedAt: stored.updatedAt } : {}), spend, running, ...(nextRun ? { nextRun } : {}), ...(held ? { held } : {}) });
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
				</div>
			)}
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
