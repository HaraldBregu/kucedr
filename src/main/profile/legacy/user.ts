export function formatUser(user: {
	name: string;
	title?: string;
	preferredName?: string;
	pronouns?: string;
	timezone?: string;
	projects?: string;
	preferences?: string;
	notes?: string;
}): string {
	return [
		`- **Name:** ${user.name}`,
		...(user.title ? [`- **Title:** ${user.title}`] : []),
		...(user.preferredName ? [`- **What to call them:** ${user.preferredName}`] : []),
		...(user.pronouns ? [`- **Pronouns:** ${user.pronouns}`] : []),
		...(user.timezone ? [`- **Timezone:** ${user.timezone}`] : []),
		...(user.projects ? [`- **Projects:** ${user.projects}`] : []),
		...(user.preferences ? [`- **Preferences:** ${user.preferences}`] : []),
		...(user.notes ? [`- **Notes:** ${user.notes}`] : []),
	].join('\n');
}
