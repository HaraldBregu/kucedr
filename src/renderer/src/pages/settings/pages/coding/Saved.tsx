import React from 'react';
import { KeyRound } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { CodingAccount } from '@shared/coding_types';
import { Button } from '@/components/ui/button';

// API keys saved in Settings > Providers, picked by provider; the key itself stays in the main process.
export function CodingSavedKeys({
	saved,
	onPick,
}: {
	readonly saved: readonly CodingAccount[];
	readonly onPick: (provider: string) => void;
}): React.JSX.Element | null {
	const { t } = useTranslation();
	if (saved.length === 0) return null;
	return (
		<div className="grid gap-1.5">
			<p className="text-xs text-muted-foreground">{t('settings.coding.savedKeys')}</p>
			<div className="flex flex-wrap gap-2">
				{saved.map((provider) => (
					<Button key={provider.id} type="button" variant="outline" size="sm" onClick={() => onPick(provider.id)}>
						<KeyRound aria-hidden="true" />
						{provider.name}
					</Button>
				))}
			</div>
			<p className="text-xs text-muted-foreground">{t('settings.coding.orTypeKey')}</p>
		</div>
	);
}
