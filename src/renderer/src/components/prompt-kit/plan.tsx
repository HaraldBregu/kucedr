import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleStop } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function PlanStop({ output }: { readonly output: unknown }) {
	const { t } = useTranslation();
	const [stopped, setStopped] = useState(false);
	const [busy, setBusy] = useState(false);
	let result = output;
	if (typeof output === 'string') {
		try {
			result = JSON.parse(output);
		} catch {
			return null;
		}
	}
	const planId =
		result && typeof result === 'object' && 'planId' in result && typeof result.planId === 'string'
			? result.planId
			: undefined;
	if (!planId) return null;
	if (stopped)
		return <p className="mt-1 text-xs text-muted-foreground">{t('chat.plan.stopped', 'Plan stopped')}</p>;
	return (
		<Button
			type="button"
			variant="destructive"
			size="xs"
			className="mt-1"
			disabled={busy}
			onClick={() => {
				setBusy(true);
				void window.agent
					.stopPlan(planId)
					.then(() => setStopped(true))
					.finally(() => setBusy(false));
			}}
		>
			<CircleStop />
			{t('chat.plan.stop', 'Stop plan')}
		</Button>
	);
}
