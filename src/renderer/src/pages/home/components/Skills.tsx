import { useTranslation } from 'react-i18next';
import { Sparkles, X } from '@kucedr/icons';
import { Badge } from '@/components/ui/badge';

export function ActiveSkills({
	skillIds,
	disabled,
	onRemove,
}: {
	readonly skillIds: readonly string[];
	readonly disabled: boolean;
	readonly onRemove: (skillId: string) => void;
}) {
	const { t } = useTranslation();
	if (skillIds.length === 0) return null;
	return (
		<div role="group" aria-label={t('chat.skills.active', 'Active skills')} className="mb-2 flex flex-wrap gap-1.5">
			{skillIds.map((skillId) => (
				<Badge key={skillId} variant="secondary" className="pr-1">
					<Sparkles data-icon="inline-start" />
					{skillId}
					<button
						type="button"
						disabled={disabled}
						aria-label={t('chat.skills.stop', { name: skillId, defaultValue: 'Stop using the {{name}} skill' })}
						className="rounded-full p-0.5 hover:bg-muted disabled:opacity-50"
						onClick={() => onRemove(skillId)}
					>
						<X className="size-3" />
					</button>
				</Badge>
			))}
		</div>
	);
}
