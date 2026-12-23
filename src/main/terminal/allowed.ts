import { readFileSync } from 'node:fs';
import path from 'node:path';
import { TOOLS_SERVER } from '../../shared/hook';

const READS = /^(Read|Glob|Grep)\b|^Bash\((ls|cat|head|tail|wc|pwd|which|grep|rg|stat|git (status|diff|log|show))([ :][^;&|<>$`()]*)?\)$/;

export function allowed(config: string, folder: string): string[] {
	const files = [path.join(config, 'settings.json')];
	for (let at = folder; ; at = path.dirname(at)) {
		files.push(path.join(at, '.claude', 'settings.json'), path.join(at, '.claude', 'settings.local.json'));
		if (at === path.dirname(at)) break;
	}
	const rules = files.flatMap((file): unknown[] => {
		try {
			const { permissions } = JSON.parse(readFileSync(file, 'utf8')) as { permissions?: { allow?: unknown } };
			return Array.isArray(permissions?.allow) ? permissions.allow : [];
		} catch {
			return [];
		}
	});
	return [...new Set(rules)].filter(
		(rule): rule is string => typeof rule === 'string' && !READS.test(rule) && !`mcp__${TOOLS_SERVER}__`.startsWith(rule.split('*')[0])
	);
}
