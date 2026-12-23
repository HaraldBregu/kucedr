import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { realpathSync, statSync } from 'node:fs';
import type {
	CodingSettings,
	CodingRunRequest,
	CodingResponseEvent,
	CodingRunResult,
	CodingAuthEvent,
	CodingAuthStatus,
	CodingAccount,
	CoderHarness,
	CoderInteractionResponse,
} from '../../shared/coding_types';
import { isCodingSettings } from '../../shared/coding_types';
import { userDataLocation } from '../shared/user_data_location';
import { recordCoderUse } from '../agent/permissions/coder';
import { workspaceScope } from '../workspaces/scope';
import { CodingStore } from './store';
import { CodingProjectStore } from './projects';
import { CoderSessions, type CoderSession } from './sessions';
import { scrub } from '../shield/scrub';
import { CoderCredentials } from './credentials';
import { commandVersion } from './command';
import { codingHarnesses, type CodingHarnessEntry } from './harnesses';
import { sdkSetup } from './sdk_setup';
import { packageVersion } from './version';
import { pluginIcon } from '../plugins/plugins_icon';
import { resourceRoot } from '../shared/resource_root';
import { getProvider, listProviders } from '../settings_store';
import { loadProviders } from '../models';
import { HARNESS_PROTOCOLS } from './harness/protocols';
import type { HostSkill, HostTools } from './host/protocol';
import { offeredSkills } from './skills/offered';
import type { AgentsDaemon } from '../daemon/client';
import type { CodingHarness, HarnessContext, HarnessEvent } from './harness/types';

interface CodingDependencies {
	readonly store: CodingStore;
	readonly projects: CodingProjectStore;
	readonly harnesses?: Readonly<Record<string, CodingHarness>>;
	readonly sessions?: CoderSessions;
	readonly credentials?: Pick<CoderCredentials, 'get' | 'set'>;
	readonly environment?: () => Promise<Record<string, string>>;
	readonly skills?: (harness: string) => HostSkill[];
	readonly daemon?: AgentsDaemon;
}
interface ActiveRun {
	ownerId: number;
	controller: AbortController;
	sessionId: string;
	projectId: string;
	steer?: (text: string) => Promise<boolean>;
	queued?: { text: string; taken: (value: boolean) => void }[];
}
interface PendingInteraction {
	runId: string;
	ownerId: number;
	resolve: (response: CoderInteractionResponse) => void;
}

export class Coder {
	private readonly sessions: CoderSessions;
	private readonly credentials: Pick<CoderCredentials, 'get' | 'set'>;
	private readonly harnesses = new Map<string, CodingHarness>();
	private readonly runs = new Map<string, ActiveRun>();
	private readonly interactions = new Map<string, PendingInteraction>();
	private readonly auth = new Map<number, AbortController>();
	private readonly answers = new Map<number, (answer: string) => void>();
	private readonly signedIn = new Set<string>();
	private readonly versions = new Map<string, string>();
	constructor(private readonly dependencies: CodingDependencies) {
		this.sessions = dependencies.sessions ?? new CoderSessions();
		this.credentials = dependencies.credentials ?? new CoderCredentials();
		for (const [id, harness] of Object.entries(dependencies.harnesses ?? {}))
			this.harnesses.set(id, harness);
	}
	listHarnesses() {
		const icon = (file: string): string => pluginIcon(path.join(resourceRoot(), 'resources/icons/coding', file));
		return codingHarnesses().map(({ info, agent }) => {
			const version = this.versions.get(info.id) ?? (agent?.program ? packageVersion(agent.program) : undefined);
			return {
				...info,
				...(version ? { version } : {}),
				icon: icon(`${info.id}-light.svg`),
				iconDark: icon(`${info.id}-dark.svg`),
			};
		});
	}
	async readVersions(): Promise<void> {
		await Promise.all(
			codingHarnesses().map(async ({ info, agent }) => {
				const version = agent?.command && (await commandVersion(agent.command));
				if (version) this.versions.set(info.id, version);
				else this.versions.delete(info.id);
			})
		);
	}
	getSettings(runtime?: CoderHarness): CodingSettings {
		this.validateHarness(runtime);
		return this.dependencies.store.get(runtime);
	}
	saveSettings(settings: CodingSettings): CodingSettings {
		this.validateSettings(settings);
		return this.dependencies.store.set(settings);
	}
	setApiKey(key: string, runtime?: CoderHarness, provider?: string): void {
		const value = provider ? this.savedKey(provider) : key;
		if (typeof value !== 'string') throw new Error('Invalid Coder API key.');
		this.credentials.set(this.entry(this.getSettings(runtime).runtime).credentialKey, value);
	}
	// Providers with a key in Settings > Providers. Only their names leave the main process. A Kucedr account's sign-in token
	// is no API key for another vendor, so account providers are left out.
	savedKeys(): CodingAccount[] {
		const accounts = new Set(loadProviders().filter((entry) => entry.authentication === 'account').map((entry) => entry.id));
		return listProviders('models')
			.filter((provider) => provider.apiKey && !accounts.has(provider.id))
			.map((provider) => ({ id: provider.id, name: provider.name }));
	}
	private savedKey(provider: string): string {
		const key = this.savedKeys().some((entry) => entry.id === provider) ? getProvider(provider)?.apiKey : undefined;
		if (!key) throw new Error(`No API key is saved for ${provider} in Settings > Providers.`);
		return key;
	}
	// Each check records whether the agent is signed in, so the main agent only sees signed-in agents. terminal, for Claude only: what
	// the user's own Claude Code offers, as a bot's terminal runs it, which says nothing of that.
	async listModels(runtime?: CoderHarness, terminal = false) {
		const selected = this.getSettings(runtime).runtime;
		if (terminal) return this.requireHarness(selected).listModels(true);
		try {
			const catalog = await this.requireHarness(selected).listModels();
			if (catalog.providers.some((provider) => provider.configured)) this.signedIn.add(selected);
			else this.signedIn.delete(selected);
			return catalog;
		} catch (error) {
			this.signedIn.delete(selected);
			throw error;
		}
	}
	// The agent's own slash commands; none for an agent that takes no commands as a message.
	async listCommands(runtime?: CoderHarness) {
		return (await this.requireHarness(this.getSettings(runtime).runtime).listCommands?.()) ?? [];
	}
	signedInHarnesses() {
		return this.listHarnesses().filter((harness) => this.signedIn.has(harness.id));
	}
	async checkSignIns(): Promise<void> {
		await Promise.allSettled(this.listHarnesses().map((harness) => this.listModels(harness.id)));
	}
	async getSession(projectId: string, id: string) {
		const session = this.requireSession(id);
		this.assertProject(session, projectId);
		return this.sessions.snapshot(session);
	}
	async deleteSession(projectId: string, id: string) {
		this.assertIdle(id);
		const session = this.sessions.read(id);
		if (!session) return false;
		this.assertProject(session, projectId);
		if (session.nativeSessionId)
			try {
				await this.requireHarness(session.runtime).deleteSession?.(session.nativeSessionId);
			} catch (error) {
				console.warn('[coding]', "The agent's own copy of a session could not be deleted.", error);
			}
		return this.sessions.delete(id);
	}
	private canonicalDirectory(directory: string): string {
		if (!path.isAbsolute(directory)) throw new Error('Working directory must be absolute.');
		const canonical = realpathSync(directory);
		if (!statSync(canonical).isDirectory()) throw new Error('Working directory is unavailable.');
		return canonical;
	}

	// held: the turn goes on in the agents daemon when the app closes; attach: it runs there already under this run id, so
	// nothing new is asked of it and what it told before the app closed is told again first; tools: the app's own, for a bot's turn.
	async send(
		ownerId: number,
		runId: string,
		request: CodingRunRequest,
		emit: (event: CodingResponseEvent) => void,
		held?: { readonly attach: boolean; readonly tools?: HostTools }
	): Promise<CodingRunResult> {
		if (this.runs.has(runId)) throw new Error('Coder run id is already active.');
		const id = request.sessionId ?? randomUUID();
		this.assertIdle(id);
		const run: ActiveRun = {
			ownerId,
			controller: new AbortController(),
			sessionId: id,
			projectId: request.projectId,
		};
		this.runs.set(runId, run);
		let session: CoderSession | undefined;
		let eventContext = { runId, projectId: request.projectId, sessionId: id };
		const publish = (event: HarnessEvent): void => {
			const value = scrub({ ...event, ...eventContext }) as CodingResponseEvent;
			if (session) {
				try {
					this.sessions.append(id, value);
				} catch (error) {
					console.error('[coding] Could not record the session event', error);
				}
			}
			if (
				!run.controller.signal.aborted ||
				event.type === 'status' ||
				event.type === 'error' ||
				event.type === 'interaction-resolved' ||
				event.type === 'command-end' ||
				event.type === 'usage'
			)
				emit(value);
		};
		let defaultModel = false;
		// The model of before, kept until the agent's own default has answered: until then its session goes on with that one.
		let former: string | undefined;
		try {
			const candidate = this.sessions.read(id);
			if (candidate) {
				this.assertProject(candidate, request.projectId);
				session = candidate;
				if (
					request.settings &&
					(['runtime', 'providerId', 'modelId', 'thinkingLevel', 'toolMode'] as const).some(
						(key) => request.settings![key] !== session!.settings[key]
					)
				)
					throw new Error('Save session settings before starting a run.');
				const changes = {
					...(request.toolMode ? { toolMode: request.toolMode } : {}),
					...(request.modelId !== undefined ? { modelId: request.modelId } : {}),
					...(request.thinkingLevel ? { thinkingLevel: request.thinkingLevel } : {}),
				};
				defaultModel = request.modelId === '' && session.settings.modelId !== '';
				if (defaultModel) former = session.settings.modelId;
				if ((Object.keys(changes) as (keyof typeof changes)[]).some((key) => changes[key] !== session!.settings[key])) {
					session = { ...session, settings: { ...session.settings, ...changes } };
					this.sessions.save(session);
				}
			} else if (request.sessionId && request.projectId) {
				throw new Error('Coder session was not found for this project.');
			} else {
				const selected = request.projectId ? this.requireProject(request.projectId) : undefined;
				const settings = request.settings ?? selected?.settings ?? this.getSettings();
				this.validateSettings(settings);
				const cwd = request.workingDirectory ?? selected?.settings?.workingDirectory ?? selected?.directory ?? settings.workingDirectory;
				if (!cwd) throw new Error('Choose a working directory.');
				const directory = this.canonicalDirectory(cwd);
				const project = selected ?? this.dependencies.projects.add(directory);
				session = this.sessions.create(project.id, directory, settings, request.input, id);
			}
			this.requireProject(session.projectId);
			if (this.canonicalDirectory(session.workingDirectory) !== session.workingDirectory)
				throw new Error('The session working directory has changed.');
			if (
				request.workingDirectory &&
				this.canonicalDirectory(request.workingDirectory) !== session.workingDirectory
			)
				throw new Error('Create a new session to change directory.');
			run.projectId = session.projectId;
			eventContext = { ...eventContext, projectId: session.projectId };
			run.controller.signal.throwIfAborted();
			const skills = (this.dependencies.skills ?? offeredSkills)(session.runtime);
			const workspace = workspaceScope.getStore();
			if (held?.attach) {
				emit({ type: 'status', status: 'started', ...eventContext });
				for (const event of this.sessions.events(id, runId)) emit(event);
			} else {
				this.sessions.append(id, {
					type: 'prompt',
					runId,
					input: request.input,
					mode: request.mode,
					skills: skills.map(({ name, version }) => ({ name, ...(version ? { version } : {}) })),
				});
				publish({ type: 'status', status: 'started' });
			}
			const context: HarnessContext = {
				projectId: session.projectId,
				cwd: session.workingDirectory,
				settings: session.settings,
				nativeSessionId: session.nativeSessionId,
				...(defaultModel ? { defaultModel } : {}),
				skills,
				...(request.system ? { system: request.system } : {}),
				...(request.files?.length ? { files: request.files } : {}),
				...(request.modes ? { modes: request.modes } : {}),
				...(held ? { held: { id: runId, attach: held.attach } } : {}),
				...(held?.tools ? { tools: held.tools } : {}),
				signal: run.controller.signal,
				emit: publish,
				saveSession: async (nativeSessionId) => {
					session = { ...session!, nativeSessionId };
					this.sessions.save(session);
				},
				onSteer: (steer) => {
					run.steer = steer;
					for (const { text, taken } of run.queued?.splice(0) ?? []) void steer(text).then(taken);
				},
				approve: async (interaction) => {
					run.controller.signal.throwIfAborted();
					if (session!.settings.toolMode === 'auto' && interaction.kind !== 'input') {
						recordCoderUse(workspace, interaction.toolName, 'allow');
						return { approved: true };
					}
					const requestId = randomUUID();
					const response = await new Promise<CoderInteractionResponse>((resolve) => {
						const abort = (): void => {
							this.interactions.delete(requestId);
							resolve({ approved: false });
						};
						run.controller.signal.addEventListener('abort', abort, { once: true });
						this.interactions.set(requestId, {
							runId,
							ownerId,
							resolve: (value) => {
								run.controller.signal.removeEventListener('abort', abort);
								this.interactions.delete(requestId);
								resolve(value);
							},
						});
						publish({ ...interaction, type: 'interaction', requestId });
					});
					publish({ type: 'interaction-resolved', requestId, approved: response.approved });
					if (interaction.kind !== 'input')
						recordCoderUse(workspace, interaction.toolName, response.approved ? 'approve' : 'reject');
					run.controller.signal.throwIfAborted();
					return response;
				},
			};
			const output = await this.requireHarness(session.runtime).run(request.input, context);
			run.controller.signal.throwIfAborted();
			former = undefined;
			publish({ type: 'status', status: 'completed' });
			this.dependencies.projects.touch(session.projectId);
			return { projectId: session.projectId, sessionId: id, output };
		} catch (error) {
			if (run.controller.signal.aborted) publish({ type: 'status', status: 'cancelled' });
			else
				publish({
					type: 'error',
					message: error instanceof Error ? error.message : 'Coder run failed.',
				});
			throw error;
		} finally {
			run.controller.abort();
			this.runs.delete(runId);
			for (const { taken } of run.queued?.splice(0) ?? []) taken(false);
			if (session) {
				const snapshot = this.sessions.snapshot(session);
				this.sessions.save({
					...session,
					...(former ? { settings: { ...session.settings, modelId: former } } : {}),
					updatedAt: new Date().toISOString(),
					messageCount: snapshot.session.messageCount,
				});
			}
		}
	}
	respond(
		runId: string,
		requestId: string,
		response: CoderInteractionResponse,
		ownerId: number
	): boolean {
		if (
			!response ||
			typeof response.approved !== 'boolean' ||
			(response.answers !== undefined &&
				(typeof response.answers !== 'object' ||
					response.answers === null ||
					Array.isArray(response.answers) ||
					Object.values(response.answers).some((v) => typeof v !== 'string')))
		)
			throw new Error('Invalid Coder interaction response.');
		const pending = this.interactions.get(requestId);
		if (!pending || pending.runId !== runId || pending.ownerId !== ownerId) return false;
		pending.resolve(response);
		return true;
	}
	cancel(runId: string, ownerId: number): boolean {
		const run = this.runs.get(runId);
		if (!run || run.ownerId !== ownerId) return false;
		run.controller.abort();
		return true;
	}
	// Hands a correction to a running turn and says whether the turn took it; the session log keeps
	// a taken one as the user's next message.
	async steer(runId: string, text: string, ownerId: number): Promise<boolean> {
		const run = this.runs.get(runId);
		if (!run || run.ownerId !== ownerId || run.controller.signal.aborted) return false;
		const taken = await (run.steer?.(text) ??
			new Promise<boolean>((resolve) => (run.queued ??= []).push({ text, taken: resolve })));
		if (taken)
			this.sessions.append(run.sessionId, {
				type: 'prompt',
				runId: `${runId}:${randomUUID()}`,
				input: text,
				mode: 'agent',
			});
		return taken;
	}
	cancelWindow(ownerId: number): void {
		for (const [id, run] of this.runs) if (run.ownerId === ownerId) this.cancel(id, ownerId);
		this.cancelLogin(ownerId);
	}
	async connect(
		ownerId: number,
		emit: (event: CodingAuthEvent) => void,
		runtime?: CoderHarness
	): Promise<CodingAuthStatus> {
		const selected = this.getSettings(runtime).runtime;
		this.auth.get(ownerId)?.abort();
		const controller = new AbortController();
		this.auth.set(ownerId, controller);
		const timer = setTimeout(() => controller.abort(), 10 * 60 * 1000);
		try {
			const harness = this.requireHarness(selected);
			if (!harness.connect) throw new Error('Save an API key to connect this harness.');
			const { apiKey, ...status } = await harness.connect(
				controller.signal,
				emit,
				(event) =>
					new Promise<string>((resolve) => {
						if (controller.signal.aborted) return;
						this.answers.set(ownerId, resolve);
						const providers = this.entry(selected).agent?.providers;
						const keys = event.secret
							? this.savedKeys().filter((key) => !providers || providers.includes(key.id))
							: [];
						const saved = [
							...keys.filter((key) => key.id === event.provider),
							...keys.filter((key) => key.id !== event.provider),
						];
						emit(saved.length ? { ...event, saved } : event);
					})
			);
			const entry = this.entry(selected);
			if (apiKey) this.credentials.set(entry.credentialKey, apiKey);
			else if (entry.authentication === 'oauth2' && status.configured && this.credentials.get(entry.credentialKey))
				this.credentials.set(entry.credentialKey, '');
			return status;
		} finally {
			clearTimeout(timer);
			if (this.auth.get(ownerId) === controller) {
				this.auth.delete(ownerId);
				this.answers.delete(ownerId);
			}
		}
	}
	answerLogin(ownerId: number, answer: string, provider?: string): boolean {
		const resolve = this.answers.get(ownerId);
		if (!resolve) return false;
		const value = provider ? this.savedKey(provider) : answer;
		this.answers.delete(ownerId);
		resolve(value);
		return true;
	}
	cancelLogin(ownerId: number): boolean {
		const controller = this.auth.get(ownerId);
		if (!controller) return false;
		controller.abort();
		return true;
	}
	async disconnect(runtime?: CoderHarness, account?: string): Promise<void> {
		const selected = this.getSettings(runtime).runtime;
		await this.requireHarness(selected).disconnect?.(account);
		if (account) return;
		const entry = this.entry(selected);
		if (this.credentials.get(entry.credentialKey)) this.credentials.set(entry.credentialKey, '');
	}
	// Whether the agents daemon runs the turn, or ran it to an end not told yet.
	holds(runId: string): boolean {
		return this.dependencies.daemon?.holds(runId) === true;
	}
	// Ends a turn the agents daemon has and nobody follows.
	endTurn(runId: string): void {
		if (!this.runs.has(runId)) void this.dependencies.daemon?.turn(runId).end();
	}
	// Ends the turns the agents daemon went on with while the app was closed but for these, or, with none given, all it has.
	endHeld(but?: ReadonlySet<string>): void {
		const { daemon } = this.dependencies;
		for (const id of (but ? daemon?.left : daemon?.held) ?? []) if (!but?.has(id)) void daemon!.turn(id).end();
	}
	destroy(): void {
		for (const run of this.runs.values()) run.controller.abort();
		for (const controller of this.auth.values()) controller.abort();
		for (const harness of this.harnesses.values()) harness.destroy?.();
		this.runs.clear();
		this.auth.clear();
	}
	private assertIdle(id: string): void {
		if ([...this.runs.values()].some((r) => r.sessionId === id))
			throw new Error('This Coder session already has an active run.');
	}
	private assertProject(session: CoderSession, projectId: string): void {
		if (session.projectId !== projectId)
			throw new Error('Coder session was not found for this project.');
	}
	private requireSession(id: string): CoderSession {
		const session = this.sessions.read(id);
		if (!session) throw new Error('Coder session was not found for this project.');
		return session;
	}
	private requireProject(id: string) {
		const project = this.dependencies.projects.get(id);
		if (!project || !project.available) throw new Error('Coder project directory is unavailable.');
		return project;
	}
	private validateHarness(runtime?: CoderHarness): void {
		if (runtime !== undefined) this.entry(runtime);
	}
	private validateSettings(settings: CodingSettings): void {
		if (!this.isKnown(settings)) throw new Error('Invalid Coder settings.');
	}
	private isKnown(settings: CodingSettings): boolean {
		return isCodingSettings(settings) && codingHarnesses().some(
			(entry) =>
				entry.info.id === settings.runtime &&
				(entry.agent !== undefined || entry.info.provider.id === settings.providerId)
		);
	}
	private entry(runtime: CoderHarness): CodingHarnessEntry {
		const entry = codingHarnesses().find((item) => item.info.id === runtime);
		if (!entry) throw new Error('Invalid Coder harness.');
		return entry;
	}
	private requireHarness(runtime: CoderHarness): CodingHarness {
		const cached = this.harnesses.get(runtime);
		if (cached) return cached;
		const entry = this.entry(runtime);
		const factory = entry.protocol && HARNESS_PROTOCOLS[entry.protocol];
		if (!factory || !entry.agent)
			throw new Error(`${entry.info.name} declares no supported protocol.`);
		const harness = factory({
			directory: path.join(userDataLocation(), 'coder', runtime),
			name: entry.info.name,
			provider: { ...entry.info.provider, authentication: entry.authentication },
			...(entry.agent ? { sdk: sdkSetup(entry.agent) } : {}),
			environment: this.dependencies.environment ?? (async () => ({ ...process.env }) as Record<string, string>),
			getApiKey: () => this.credentials.get(entry.credentialKey),
			...(this.dependencies.daemon ? { daemon: this.dependencies.daemon } : {}),
		});
		this.harnesses.set(runtime, harness);
		return harness;
	}
}

export { Coder as Coding };
