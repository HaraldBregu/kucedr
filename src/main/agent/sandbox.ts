import { processTreeAlive } from './execution/alive';
import { terminateProcessTree } from './execution/terminate';
import { existsSync, lstatSync, statSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
	SandboxManager,
	VENDORED_SRT_WIN_EXE,
	getDefaultWritePaths,
	installWindowsSandboxAsync,
	resolveSrtWin,
	type SandboxRuntimeConfig,
} from '@anthropic-ai/sandbox-runtime';
import type { ChildProcess } from 'node:child_process';
import type { SandboxStatus } from '../../shared/sandbox';
import { getPermissions } from './agent_store';
import { userDataLocation } from '../shared/user_data_location';
import { ruleMatches } from './permissions/rule_matches';
import type { PermissionKind, PermissionRule } from './permissions/permissions_types';
import { mcpLocalRoot } from '../mcp/mcp_local_root';
import { currentWorkspace } from '../workspaces/current';
import { sandboxSystemReads } from './sandbox/reads';
import { privateKeys } from './sandbox/keys';
import { configWrites } from './sandbox/configs';
import { CONFIG_NAMES } from './permissions/config_target';
import { sandboxCredentials } from './sandbox/credentials';
import { refused } from './sandbox/sites';
import { isFolder } from '../shared/is_folder';
import { realPath } from '../shared/real_path';
import { isPathWithin } from './permissions/permissions_path';
import { isBroadTarget } from './permissions/broad';
import { protectedRoots } from './permissions/protected';
import { isProtectedTarget } from './permissions/protected_target';
import { approvedGrants } from './permissions/approved';
import type { PermissionGrant } from './permissions/permission_resolution';
import { skillRoots } from './permissions/skills';
import { sharedSkills } from './permissions/shared';
import { samePathOrWithin } from './permissions/same_path_or_within';
import { isRedirected } from './permissions/redirected';
import { readPolicy } from './sandbox/policy';
import { toolFolders } from './sandbox/tools';
import { makeParents } from './sandbox/parents';
import { bwrap } from './sandbox/bwrap';
import { closeShared } from './sandbox/close';
import { probe } from './sandbox/probe';
import { reachable } from './sandbox/reachable';
import { shareHelper } from './sandbox/share';
import { start } from './sandbox/start';

const WINDOWS_SANDBOX_GUIDANCE =
	'Open Settings > Permissions and complete Windows sandbox setup; administrator or IT approval may be required. Chat and non-command tools remain available.';
const WINDOWS_RIGHTS_GUIDANCE =
	'Windows did not change the rights of a folder or file, so no command runs: the user may not change them, the drive keeps none (such as exFAT), or the folder holds too many files. Tell the user which one it is when it is named below: they can take it out of the trusted or blocked locations in Settings > Permissions, or remove the workspace there. Chat and non-command tools remain available.';
const LINUX_SANDBOX_GUIDANCE =
	'Ask IT to provide bubblewrap, socat, and ripgrep and permit unprivileged user namespaces. Chat and non-command tools remain available.';
const OTHER_SANDBOX_GUIDANCE =
	'Ask your administrator to enable command sandboxing for this machine. Chat and non-command tools remain available.';
const HIDDEN_GUIDANCE =
	'Saved sign-ins, history files and system programs such as ps or top stay closed to sandboxed commands whatever folder is opened: run the command again with elevated: true, which asks the user.';
const CLOSED_BELOW_CWD =
	/\/\.(?:vscode|idea|claude\/(?:commands|agents)|git\/hooks)(?:\/|$)|\/\.(?:git\/config|gitconfig|gitmodules|bashrc|bash_profile|zshrc|zprofile|profile|ripgreprc|mcp\.json)$/i;

export interface SandboxedCommand {
	command: string;
	args: string[];
	env: NodeJS.ProcessEnv;
	commandId: string;
}

export class ExecSandbox {
	private fingerprint: string | undefined;
	private transition: Promise<void> = Promise.resolve();
	private readonly children = new Set<ChildProcess>();
	readonly temporaryDirectory = path.join(userDataLocation(), 'sandbox');
	private readonly readOnlyDirectory = path.join(userDataLocation(), 'readonly');
	private readonly readOnlyFolders = new Map<string, string>();

	requiredRoots(roots: readonly string[]): string[] {
		const resolved = roots.map(realPath);
		return [...new Set(getDefaultWritePaths().filter((value) => !value.startsWith('/dev/')).map(realPath))].filter((root) =>
			resolved.some((target) => isPathWithin(root, target)) &&
			!resolved.some((target) => isPathWithin(target, root))
		);
	}

	async wrap(
		command: string,
		cwd: string,
		commandId: string,
		signal?: AbortSignal,
		approved: readonly PermissionGrant[] = [],
		readOnly = false
	): Promise<SandboxedCommand> {
		if (readOnly) return this.wrapReadOnly(command, commandId);
		await this.ensureReady();
		if (!lstatSync(this.temporaryDirectory, { throwIfNoEntry: false })?.isDirectory()) {
			await fs.rm(this.temporaryDirectory, { force: true });
			await fs.mkdir(this.temporaryDirectory, { recursive: true });
		}
		const approvedRoots = approved.filter((grant) => grant.kind === 'exec').map((grant) => grant.root);
		if (process.platform === 'win32' && approvedRoots.length > 0) {
			throw new Error(
				'One-time access to an outside location is unavailable on Windows. Trust the location, or run the command again with elevated: true.'
			);
		}
		await makeParents(approvedRoots);
		const { config } = await this.configuration(approved);
		const customConfig = process.platform !== 'win32' || approvedRoots.length > 0
			? {
					filesystem: {
						...config.filesystem,
						allowWrite: [...(config.filesystem.allowWrite ?? []), ...approvedRoots],
					},
			}
			: undefined;
		const temporary = `'${this.temporaryDirectory.replaceAll("'", `'\\''`)}'`;
		const wrapped = await SandboxManager.wrapWithSandboxArgv(
			process.platform === 'win32' ? command : `export TMPDIR=${temporary} TMP=${temporary} TEMP=${temporary}\n${command}`,
			process.platform === 'win32' ? undefined : '/bin/sh',
			customConfig,
			signal,
			cwd,
			{ commandId, commandText: command }
		);
		if (!this.fingerprint) throw new Error('Permission changed before execution.');
		return {
			command: wrapped.argv[0],
			args: wrapped.argv.slice(1),
			env: {
				...Object.fromEntries(Object.entries(wrapped.env).filter(([key, value]) => process.env[key] !== value)),
				TMPDIR: this.temporaryDirectory,
				TMP: this.temporaryDirectory,
				TEMP: this.temporaryDirectory,
			},
			commandId,
		};
	}

	track(child: ChildProcess): void {
		for (const previous of this.children) {
			if (!processTreeAlive(previous)) this.children.delete(previous);
		}
		this.children.add(child);
		child.once('close', () => {
			if (!processTreeAlive(child)) this.children.delete(child);
		});
	}

	annotate(commandId: string, stderr: string, failed: boolean): string {
		const hosts = [...refused];
		refused.clear();
		const annotated = SandboxManager.annotateStderrWithSandboxFailures(commandId, stderr);
		if (failed && /^(?:\S*\/)?(?:bwrap|apply-seccomp): /.test(stderr))
			return `${stderr}\nThe command sandbox cannot start on this computer. Tell the user to open Settings > Permissions.`;
		const output = stderr.replaceAll('\r', '');
		const named = (text: string): boolean =>
			text
				.toLowerCase()
				.split(/[\s/\\'"`:]+/)
				.some((part, index, parts) =>
					part === '.git' ? ['hooks', 'config'].includes(parts[index + 1]) : CONFIG_NAMES.includes(part)
				);
		const permissions = getPermissions();
		const writable = [
			...permissions.exec.allow,
			...(approvedGrants.getStore() ?? [])
				.filter((grant) => grant.kind === 'exec')
				.map(({ root }) => ({ root, recursive: true })),
		];
		const stays = (file: string): boolean =>
			named(file) &&
			((!isFolder(file) && named(path.basename(file))) ||
				writable.some((rule) => ruleMatches(rule, file)) ||
				(isPathWithin(process.cwd(), file) && CLOSED_BELOW_CWD.test(file)));
		const scratch: PermissionRule = { root: this.temporaryDirectory, recursive: true };
		const ruled = (file: string, ...kinds: PermissionKind[]): boolean =>
			kinds.some((kind) => permissions[kind].deny.some((rule) => ruleMatches(rule, file)));
		const free = (file: string): boolean =>
			[...writable, scratch].some((rule) => ruleMatches(rule, file)) &&
			!stays(file) &&
			!ruled(file, 'read', 'write', 'exec') &&
			(ruleMatches(scratch, file) || !isProtectedTarget(file, 'write'));
		const [, moved, target] =
			output.match(
				/(?:rename|cannot move) ['"`]?(\/[^\s'"`:]+)['"`]? to ['"`]?(\S+?)['"`]?: (?:Operation not permitted|Permission denied|Read-only file system)/
			) ?? [];
		const blocked =
			moved && (path.isAbsolute(target) ? free(target) : !free(moved))
				? moved
				: (output.match(
						/(?<![^\s'"`:])(\/[^\s'"`:]+)['"`]?: (?:Operation not permitted|Permission denied|Read-only file system)/
					)?.[1] ??
					output.match(
						/(?:operation not permitted|permission denied)[:,] (?:\w+ )?['"]?(\/[^'"\n]{1,4096})['"]?$/im
					)?.[1]);
		const folder =
			blocked &&
			(blocked !== moved && (isFolder(blocked) || isBroadTarget(path.dirname(blocked))) ? blocked : path.dirname(blocked));
		const here = folder ? ` (here readRoots: [${JSON.stringify(folder)}])` : '';
		const settings =
			process.platform === 'darwin' &&
			(blocked
				? stays(blocked)
				: output
						.split('\n')
						.some(
							(line) =>
								/operation not permitted|permission denied/i.test(line) && named(line.replace(/^\S+: line \d+: /, ''))
						));
		const sealed = blocked && (['read', 'write'] as const).find((kind) => isProtectedTarget(blocked, kind));
		const signIn = (file: string): boolean => sandboxCredentials().some((root) => samePathOrWithin(file, root));
		const hidden = blocked && ((/^\/(usr\/)?s?bin\//.test(blocked) && !isFolder(blocked)) || signIn(blocked));
		const ask =
			sealed === 'read'
				? 'That place is closed to the agent: no approval opens it.'
				: blocked && ruled(blocked, 'read', 'exec')
					? "The user's permission settings block commands there: no approval opens it to a command."
					: blocked && ruled(blocked, 'write')
						? `The user's permission settings block writing there. A command that only reads there may need the folder in readRoots${here}.`
						: sealed
							? `No approval lets a sandboxed command or the file tools write there: write somewhere else, such as the workspace. A command that only reads there may need the folder in readRoots${here}.`
							: hidden
								? HIDDEN_GUIDANCE
								: settings
									? `That path is or lies in a settings folder or file, such as .git/hooks, .git/config, .claude, .codex, .vscode, .idea or .mcp.json. A command may read one outside the workspace once its folder is in readRoots${here}, but may not create or change one inside the workspace or below a folder given in additionalRoots: change it with write or edit, or run the command again with elevated: true. Both ask the user.`
									: `Run the command again with the outside folder, or the one file it needs, in readRoots when it only reads it${here}, or with the folder in additionalRoots when it writes there: the app then asks the user with an approval card.${process.platform === 'darwin' ? ' If the command had the folder that way already, something else closes it: the sandbox (saved sign-ins, key files and other processes need elevated: true), the rights of the file itself, or macOS, where the user can allow it in System Settings > Privacy & Security.' : process.platform === 'win32' ? ' For one file use more < file or PowerShell: type, copy, findstr and dir need its whole folder. If the folder is trusted already, something else closes it. A place the user blocked or another workspace stays closed: tell the user and do not reach it another way. For a saved sign-in, a settings file such as .git/config or the rights of the file itself, run the command again with elevated: true, which asks the user.' : ''}`;
		if (hosts.length > 0) {
			return `${annotated.replaceAll('(user denied)', '(not on the allowed sites)')}\nNetwork access to ${hosts.join(', ')} was refused: commands may only reach the sites allowed in Settings > Privacy. Retry with allowHosts listing the sites the command needs to ask the user.`;
		}
		if (annotated !== stderr) {
			return `${annotated}\nA sandbox restriction blocked this operation. ${ask} A command that listens on a port or connects to a local service needs elevated.`;
		}
		if (/operation not permitted|permission denied|read-only file system|access is denied|\bEPERM\b/i.test(stderr)) {
			return `${stderr}\nThe sandbox may have blocked this operation. ${ask} A command that listens on a port or connects to a local service needs elevated.`;
		}
		const missing = [...stderr.matchAll(/(?<![^\s'"`:])(\/[^\s'"`:]+)['"`]?: No such file or directory/g)].find(([, file]) => existsSync(file))?.[1];
		if (missing) {
			return `${stderr}\nThat path exists, but the sandbox hides it. ${signIn(missing) ? HIDDEN_GUIDANCE : 'To ask the user, list that folder or file in readRoots when the command only reads it, or the folder in additionalRoots when it writes there.'}`;
		}
		return stderr;
	}

	cleanup(commandId?: string): void {
		if (commandId) {
			const folder = this.readOnlyFolders.get(commandId);
			if (folder) {
				this.readOnlyFolders.delete(commandId);
				void fs.rm(folder, { recursive: true, force: true }).catch(() => undefined);
				return;
			}
		}
		SandboxManager.cleanupAfterCommand();
	}

	async status(): Promise<SandboxStatus> {
		const guidance =
			process.platform === 'win32'
				? WINDOWS_SANDBOX_GUIDANCE
				: process.platform === 'linux'
					? LINUX_SANDBOX_GUIDANCE
					: OTHER_SANDBOX_GUIDANCE;
		if (!SandboxManager.isSupportedPlatform()) {
			return {
				state: 'unavailable',
				platform: process.platform,
				message: `Command sandboxing is unavailable on ${process.platform}. ${guidance}`,
			};
		}
		try {
			const dependencies =
				process.platform === 'win32'
					? await import('@anthropic-ai/sandbox-runtime').then(
							({ checkWindowsDependenciesAsync }) =>
								checkWindowsDependenciesAsync({
									srtWin: resolveSrtWin({ path: this.vendoredWindowsPath() }),
								})
						)
					: await SandboxManager.checkDependenciesAsync();
			if (dependencies.errors.length > 0) {
				return {
					state: process.platform === 'win32' ? 'setup_required' : 'unavailable',
					platform: process.platform,
					...(process.platform === 'linux' ? { cause: 'missing' as const } : {}),
					message: `${[...dependencies.errors, ...dependencies.warnings].join('\n')}\n${guidance}`,
				};
			}
			const failure =
				process.platform === 'linux' ? await probe(this.vendoredSeccompPath()) : undefined;
			if (failure) return { state: 'unavailable', platform: process.platform, ...failure };
			return { state: 'ready', platform: process.platform };
		} catch (error) {
			return {
				state: process.platform === 'win32' ? 'setup_required' : 'unavailable',
				platform: process.platform,
				message: `${error instanceof Error ? error.message : String(error)}\n${guidance}`,
			};
		}
	}

	async setup(): Promise<SandboxStatus> {
		if (process.platform !== 'win32') return this.status();
		const srtWin = resolveSrtWin({ path: this.vendoredWindowsPath() });
		const result = await installWindowsSandboxAsync({ srtWin });
		if (result.cancelled) {
			return {
				state: 'setup_required',
				platform: process.platform,
				message: 'Windows sandbox setup was cancelled.',
			};
		}
		await shareHelper(srtWin);
		await this.invalidate();
		return this.status();
	}

	async invalidate(): Promise<void> {
		await this.turn(() => this.reset());
	}

	async reset(): Promise<void> {
		this.fingerprint = undefined;
		await this.stopChildren();
		await SandboxManager.reset();
	}

	private async ensureReady(): Promise<void> {
		const { config, apart, fingerprint } = await this.configuration();
		const ready = (): boolean => this.fingerprint === fingerprint && SandboxManager.isSandboxingEnabled();
		if (ready()) return;
		await this.turn(async () => {
			if (ready()) return;
			if (!SandboxManager.isSupportedPlatform()) {
				throw new Error(`Command sandboxing is unavailable on ${process.platform}.`);
			}
			await fs.mkdir(this.temporaryDirectory, { recursive: true });
			if (SandboxManager.isSandboxingEnabled()) await this.reset();
			try {
				if (process.platform === 'win32') await shareHelper(resolveSrtWin({ path: this.vendoredWindowsPath() }));
				await start(config);
				await closeShared(apart);
			} catch (cause) {
				const detail = cause instanceof Error ? cause.message : String(cause);
				const guidance =
					process.platform === 'win32'
						? /srt-win acl|icacls/.test(detail)
							? WINDOWS_RIGHTS_GUIDANCE
							: WINDOWS_SANDBOX_GUIDANCE
						: process.platform === 'linux'
							? LINUX_SANDBOX_GUIDANCE
							: OTHER_SANDBOX_GUIDANCE;
				throw new Error(`Command sandbox is unavailable. ${guidance}\n${detail}`, { cause });
			}
			this.fingerprint = fingerprint;
		});
	}

	private async turn(work: () => Promise<void>): Promise<void> {
		const current = this.transition.then(work);
		this.transition = current.catch(() => undefined);
		await current;
	}

	private async configuration(approved: readonly PermissionGrant[] = []): Promise<{
		config: SandboxRuntimeConfig;
		apart: string[];
		fingerprint: string;
	}> {
		await fs.mkdir(this.readOnlyDirectory, { recursive: true });
		const permissions = getPermissions();
		const roots = (rules: PermissionRule[]): string[] => rules.map((rule) => rule.root);
		const intact = (rule: PermissionRule): boolean => !isRedirected(rule.root, roots(permissions.exec.allow));
		const execAllow = permissions.exec.allow.filter(intact);
		const approvedRoots = approved.filter((grant) => grant.kind === 'exec').map((grant) => grant.root);
		const explicitReadDenies = roots([...permissions.exec.deny, ...permissions.read.deny]);
		const explicitWriteDenies = roots([...permissions.exec.deny, ...permissions.write.deny]);
		const allowWrite = [
			...roots(execAllow),
			this.temporaryDirectory,
		];
		const writable: PermissionRule[] = [
			...execAllow,
			{ root: this.temporaryDirectory, recursive: false },
			...approvedRoots.map((root) => ({ root, recursive: true })),
		];
		const guarded = protectedRoots();
		const plain = (root: string): string => (process.platform === 'darwin' ? root.replace(/[*?[\]]/g, '?') : root);
		const temporary = path.join(realPath(path.dirname(this.temporaryDirectory)), path.basename(this.temporaryDirectory));
		const servers = realPath(mcpLocalRoot());
		const configs = configWrites([...roots(execAllow), ...approvedRoots]);
		const denyWrite = [
			...explicitWriteDenies,
			...getDefaultWritePaths().filter((value) =>
				!value.startsWith('/dev/') &&
				!writable.some((rule) => ruleMatches(rule, value))
			),
			...(await this.protectedWrites(guarded.write, [...guarded.writable, temporary])).map(plain),
			...(guarded.writable.some((folder) => isPathWithin(servers, folder)) ? [] : [plain(servers)]),
			...configs,
		];
		const denyRead = [...explicitReadDenies, ...guarded.read.map(plain), ...sandboxCredentials(), ...privateKeys()];
		const closed = [...explicitReadDenies, ...sandboxCredentials(), currentWorkspace().sessions];
		const skills = skillRoots().filter((root) => !isRedirected(root, roots(permissions.exec.allow)));
		const kept = (root: string): boolean =>
			!isProtectedTarget(root, 'read', guarded) && !closed.some((folder) => samePathOrWithin(root, folder));
		const windowsPath = this.vendoredWindowsPath();
		const seccompPath = this.vendoredSeccompPath();
		const settled = approved.map((grant) => realPath(grant.root));
		if (settled.some((root, index) => root.normalize('NFC') !== approved[index].root.normalize('NFC')))
			throw new Error('Permission changed before execution.');
		const reads =
			process.platform === 'win32'
				? {
						denyRead,
						allowRead: [
							...new Set([
								...roots(permissions.read.allow.filter(intact)).filter(kept),
								...skills.filter(
									(root) => kept(root) && (isPathWithin(os.homedir(), root) || !isPathWithin(process.resourcesPath, root))
								),
							]),
						],
					}
				: readPolicy(
						[...denyRead, currentWorkspace().sessions],
						[
							...roots(permissions.read.allow.filter(intact)),
							...roots(execAllow),
							...skills,
						],
						[temporary, ...toolFolders(), ...(process.platform === 'linux' ? [seccompPath] : [])],
						[...roots(execAllow), temporary, ...approvedRoots],
						sharedSkills().filter(kept),
						settled
					);
		const filesystem = { ...reads, allowWrite, denyWrite };
		let apart: string[] = [];
		let files: string[] = [];
		if (process.platform === 'win32') {
			const opened = [...reads.allowRead, ...allowWrite];
			filesystem.denyRead = reachable(denyRead, opened);
			filesystem.denyWrite = reachable(denyWrite, opened).filter((target) => !filesystem.denyRead.includes(target));
			apart = [...new Set([...explicitReadDenies, ...explicitWriteDenies, ...guarded.foreign].map(realPath))].filter(
				(target) => existsSync(target) && !filesystem.denyRead.includes(target) && !filesystem.denyWrite.includes(target)
			);
			files = [...opened, ...explicitReadDenies, ...explicitWriteDenies, ...guarded.foreign, ...configs].map((target) =>
				existsSync(target) ? String(statSync(target, { bigint: true }).ino) : ''
			);
		}
		const config: SandboxRuntimeConfig = {
			network: {
				allowedDomains: [],
				deniedDomains: [],
				allowLocalBinding: false,
				allowUnixSockets: [],
				allowAllUnixSockets: false,
			},
			filesystem,
			enableWeakerNestedSandbox: false,
			enableWeakerNetworkIsolation: false,
			allowAppleEvents: false,
			allowPty: true,
			javaAgentJarPath: this.vendoredJavaAgentPath(),
			...(process.platform === 'win32' ? { windows: { srtWin: { path: windowsPath } } } : {}),
			...(process.platform === 'linux' ? { bwrapPath: bwrap(), seccomp: { applyPath: seccompPath } } : {}),
		};
		return {
			config,
			apart,
			fingerprint: process.platform === 'win32'
				? JSON.stringify({ filesystem, apart, files, network: config.network })
				: JSON.stringify({ network: config.network }),
		};
	}

	private async wrapReadOnly(command: string, commandId: string): Promise<SandboxedCommand> {
		await this.configuration();
		const permissions = getPermissions();
		const deniedReads = [...permissions.exec.deny, ...permissions.read.deny];
		await fs.mkdir(this.temporaryDirectory, { recursive: true });
		const folder = await fs.mkdtemp(`${this.readOnlyDirectory}${path.sep}`);
		const home = path.join(folder, 'home');
		await fs.mkdir(home);
		const settingsPath = path.join(folder, 'settings.json');
		const readPaths = [
			currentWorkspace().files,
			this.temporaryDirectory,
			home,
			...sandboxSystemReads(),
			...(process.platform === 'linux' ? [this.vendoredSeccompPath()] : []),
		].filter((value) => !deniedReads.some((rule) => ruleMatches(rule, value)));
		const persistentDefaults = getDefaultWritePaths().filter(
			(value) => !value.startsWith('/dev/')
		);
		const config: SandboxRuntimeConfig = {
			network: {
				allowedDomains: [],
				deniedDomains: ['*'],
				allowLocalBinding: false,
				allowUnixSockets: [],
				allowAllUnixSockets: false,
			},
			filesystem: {
				denyRead: [path.parse(currentWorkspace().files).root, ...deniedReads.map((rule) => rule.root), ...protectedRoots().read, ...sandboxCredentials(), ...privateKeys()],
				allowRead: readPaths,
				allowWrite: [this.temporaryDirectory, home],
				denyWrite: [currentWorkspace().files, ...persistentDefaults],
			},
			enableWeakerNestedSandbox: false,
			enableWeakerNetworkIsolation: false,
			allowAppleEvents: false,
			allowPty: false,
			javaAgentJarPath: this.vendoredJavaAgentPath(),
			...(process.platform === 'win32'
				? { windows: { srtWin: { path: this.vendoredWindowsPath() } } }
				: {}),
			...(process.platform === 'linux'
				? { bwrapPath: bwrap(), seccomp: { applyPath: this.vendoredSeccompPath() } }
				: {}),
		};
		await fs.writeFile(settingsPath, JSON.stringify(config), { mode: 0o600 });
		this.readOnlyFolders.set(commandId, folder);
		const cliPath = path.resolve(path.dirname(VENDORED_SRT_WIN_EXE), '..', '..', '..', 'dist', 'cli.js');
		return {
			command: process.execPath,
			args: [cliPath, '--settings', settingsPath, '-c', command],
			env: {
				ELECTRON_RUN_AS_NODE: '1',
				HOME: home,
				TMPDIR: this.temporaryDirectory,
				TMP: this.temporaryDirectory,
				TEMP: this.temporaryDirectory,
			},
			commandId,
		};
	}

	private async protectedWrites(roots: readonly string[], writable: readonly string[]): Promise<string[]> {
		const nested = await Promise.all(roots.map(async (root) => {
			if (writable.some((directory) => isPathWithin(directory, root))) return [];
			if (!writable.some((directory) => isPathWithin(root, directory))) return [root];
			const entries = await fs.readdir(root).catch(() => []);
			return this.protectedWrites(entries.map((entry) => path.join(root, entry)), writable);
		}));
		return nested.flat();
	}

	private vendoredWindowsPath(): string {
		return this.unpackedPath(VENDORED_SRT_WIN_EXE);
	}

	private vendoredJavaAgentPath(): string {
		return this.unpackedPath(
			path.resolve(path.dirname(VENDORED_SRT_WIN_EXE), '..', '..', 'java-proxy-agent', 'srt-proxy-agent.jar')
		);
	}

	private vendoredSeccompPath(): string {
		return this.unpackedPath(
			path.resolve(
				path.dirname(VENDORED_SRT_WIN_EXE),
				'..',
				'..',
				'seccomp',
				process.arch,
				'apply-seccomp'
			)
		);
	}

	private unpackedPath(value: string): string {
		return value.replace(
			`${path.sep}app.asar${path.sep}`,
			`${path.sep}app.asar.unpacked${path.sep}`
		);
	}

	private async stopChildren(): Promise<void> {
		const children = [...this.children];
		await Promise.all(
			children.map(
				(child) =>
					new Promise<void>((resolve) => {
						if (!processTreeAlive(child)) {
							resolve();
							return;
						}
						const timer = setTimeout(resolve, 2_000);
						child.once('close', () => {
							clearTimeout(timer);
							resolve();
						});
						terminateProcessTree(child);
					})
			)
		);
		this.children.clear();
	}
}
