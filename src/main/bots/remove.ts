import { botStore } from './store';

// The bot's chats stay; with the bot gone they show in the main chat list again.
export function removeBot(id: string): void {
	botStore().set('bots', botStore().get('bots').filter((bot) => bot.id !== id));
}
