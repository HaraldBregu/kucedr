import type { Plan } from './schema';

export function renderPlan(plan: Plan): string {
	const lines = [`# ${plan.goal}`, '', '## Steps', ''];
	plan.steps.forEach((step, index) => {
		const owner = step.owner.name ? `${step.owner.kind}: ${step.owner.name}` : step.owner.kind;
		const needs = step.needsPermission.length > 0 ? step.needsPermission.join(', ') : 'none';
		lines.push(
			`${index + 1}. ${step.title}`,
			`   - Owner: ${owner}`,
			`   - Done when: ${step.doneWhen}`,
			`   - Cost: ${step.costClass}`,
			`   - Needs permission: ${needs}`,
			`   - Can be undone: ${step.irreversible ? 'no' : 'yes'}`
		);
	});
	lines.push('', '## Assumptions', '', ...bullets(plan.assumptions));
	lines.push('', '## Open questions', '', ...bullets(plan.openQuestions), '');
	return lines.join('\n');
}

function bullets(items: string[]): string[] {
	return items.length > 0 ? items.map((item) => `- ${item}`) : ['- None'];
}
