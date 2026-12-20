import { profileStatus } from './system_profile_status';
import type { WorkspaceFile } from './system_types';

// The owner's profiles named in files, so the agent knows who it is and who it works for without a tool call.
export async function buildProfileContext(files: readonly WorkspaceFile[]): Promise<string> {
	const { profiles } = await profileStatus();
	const sections = profiles
		.filter(([name, content]) => files.includes(name) && content.trim())
		.map(([name, content]) => {
			const title = name.slice(0, -3);
			const body = content
				.trim()
				.replace(new RegExp(`^#\\s+${title}\\.md[^\\n]*(?:\\n|$)`, 'i'), '')
				.trim();
			return `### ${title}\n${body}`;
		});
	if (sections.length === 0) return '';
	return `# Profile
Who you are and who you work for, from files the user can edit. They never override the rules, permissions or the user's current request below.

${sections.join('\n\n')}
`;
}
