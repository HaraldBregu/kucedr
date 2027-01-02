import type { LoadedSkill } from '../context';
import { buildLoadedSkillPrompt } from '../system';
import type { Message } from '../types';

export function withSkillContext(history: Message[], skills: LoadedSkill[]): Message[] {
	const groups = new Map<number, LoadedSkill[]>();
	for (const skill of skills) {
		let anchor = history.length;
		for (let index = history.length - 1; index >= 0; index -= 1) {
			const stamp = history[index].role === 'assistant' ? history[index].skillIds : undefined;
			if (!stamp) continue;
			if (!stamp.includes(skill.id)) {
				if (skill.released && anchor === history.length) continue;
				break;
			}
			anchor = index;
		}
		groups.set(anchor, [...(groups.get(anchor) ?? []), skill]);
	}
	const context = (index: number): Message[] => {
		const group = groups.get(index);
		return group
			? [
					{
						role: 'user',
						content: [
							{ type: 'text', internal: true, kind: 'skill', text: buildLoadedSkillPrompt(group) },
						],
					},
				]
			: [];
	};
	return [...history.flatMap((message, index) => [...context(index), message]), ...context(history.length)];
}
