import { userDataLocation } from '../../shared/user_data_location';

export function debugNote(): string {
	if (!process.defaultApp) return '';
	return `\nThis is the debug app, and its data folder is ${JSON.stringify(userDataLocation())}. Use that folder wherever a skill or a tool names ~/.kucedr, which belongs to the installed app.`;
}
