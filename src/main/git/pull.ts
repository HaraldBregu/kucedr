import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { GitPullRequest } from '../../shared/git';
import { installed } from '../coding/agents/installed';
import { isPrivacyEnabled } from '../privacy/state';
import { currentWorkspace } from '../workspaces/current';
import { gitEnv } from './env';
import { gitKeys } from './keys';
import { gitRoot } from './root';

interface Check {
	readonly status?: string;
	readonly conclusion?: string;
	readonly state?: string;
}

// The branch's pull request, asked with the user's own gh. None without gh, a sign-in or a pull request.
export async function pullRequest(folder: string): Promise<GitPullRequest | undefined> {
	const root = gitRoot(folder);
	if (!root || isPrivacyEnabled() || currentWorkspace().case) return undefined;
	try {
		const { stdout } = await promisify(execFile)(installed('gh'), ['pr', 'view', '--json', 'number,title,url,state,isDraft,statusCheckRollup'], {
			cwd: root,
			env: { ...gitEnv(await gitKeys(root, '^(filter|hook)\\.')), GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' },
			timeout: 15_000,
			maxBuffer: 8 * 1024 * 1024,
			windowsHide: true,
		});
		const pull = JSON.parse(stdout) as { number: number; title: string; url: string; state: string; isDraft: boolean; statusCheckRollup?: Check[] | null };
		// A check run tells its conclusion once it is done, a commit status only its state.
		const results = (pull.statusCheckRollup ?? []).map((check) => check.conclusion || check.state || check.status || '');
		const checks = !results.length
			? undefined
			: results.some((result) => /^(FAILURE|ERROR|CANCELLED|TIMED_OUT|ACTION_REQUIRED|STARTUP_FAILURE)$/.test(result))
				? 'failed'
				: results.every((result) => /^(SUCCESS|NEUTRAL|SKIPPED)$/.test(result))
					? 'passed'
					: 'pending';
		return {
			number: pull.number,
			title: pull.title,
			url: pull.url,
			state: pull.state === 'MERGED' ? 'merged' : pull.state === 'CLOSED' ? 'closed' : pull.isDraft ? 'draft' : 'open',
			...(checks ? { checks } : {}),
		};
	} catch {
		return undefined;
	}
}
