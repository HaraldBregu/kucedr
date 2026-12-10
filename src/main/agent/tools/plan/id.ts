import path from 'node:path';
import { planPath } from './path';

export function planKey(goal: string, planId?: string): string {
	return planId ?? path.basename(planPath(goal), '.md');
}
