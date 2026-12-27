import { Bot, Clock, Folder, Globe, Hand, Laptop, ListTodo, Webhook, type LucideIcon } from 'lucide-react';
import type { BotTrigger } from '@shared/bot';

const ICONS: Record<BotTrigger['kind'], LucideIcon> = {
	schedule: Clock,
	start: Clock,
	files: Folder,
	webhook: Webhook,
	page: Globe,
	event: Bot,
	task: ListTodo,
	device: Laptop,
};

export function taskIcon(trigger?: BotTrigger): LucideIcon {
	return trigger ? ICONS[trigger.kind] : Hand;
}
