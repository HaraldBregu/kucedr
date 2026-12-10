import type { Bot } from '../../shared/bot';
import { botStore } from './store';

export function listBots(): Bot[] {
	return botStore().get('bots');
}
