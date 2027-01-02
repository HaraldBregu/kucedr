import { z } from 'zod';
import { BOT_TRIGGERS_MAX } from '../../shared/bot';
import { triggerSchema } from './tasks_trigger_schema';

export const alsoSchema = z
	.array(triggerSchema)
	.max(BOT_TRIGGERS_MAX - 1)
	.describe('Further triggers beside trigger, when more than one thing starts the task: any one of them starts it. It replaces the whole list; an empty one leaves only trigger.');
