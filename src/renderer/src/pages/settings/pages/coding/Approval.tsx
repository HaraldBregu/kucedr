import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';

// Whether a coding agent asks before it changes files or runs commands in new sessions.
export function CodingApproval({ harness }: { readonly harness: string }): React.JSX.Element {
	const { t } = useTranslation();
	const [ask, setAsk] = useState<boolean | null>(null);
	useEffect(() => {
		void window.coder.getSettings(harness).then((settings) => setAsk(settings.toolMode !== 'auto'));
	}, [harness]);
	return (
		<Switch
			checked={ask ?? true}
			disabled={ask === null}
			onCheckedChange={(checked) => {
				setAsk(checked);
				void window.coder
					.getSettings(harness)
					.then((settings) => window.coder.saveSettings({ ...settings, toolMode: checked ? 'coding' : 'auto' }))
					.catch(() => setAsk(!checked));
			}}
			aria-label={t('settings.coding.askChanges')}
		/>
	);
}
