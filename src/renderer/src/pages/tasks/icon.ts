import { Bot, Clock, Folder, Globe, Hand, Laptop, ListTodo, Webhook, type IconComponent } from '@kucedr/icons';
import type { BotTrigger } from '@shared/bot';

const ICONS: Record<BotTrigger['kind'], IconComponent> = {
	schedule: Clock,
	start: Clock,
	files: Folder,
	webhook: Webhook,
	page: Globe,
	event: Bot,
	task: ListTodo,
	device: Laptop,
};

export function taskIcon(trigger?: BotTrigger): IconComponent {
	return trigger ? ICONS[trigger.kind] : Hand;
}
