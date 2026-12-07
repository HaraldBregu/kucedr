import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';

// Full access: the coding agent changes files and runs commands in new sessions without asking.
export function CodingApproval({ harness }: { readonly harness: string }): React.JSX.Element {
	const { t } = useTranslation();
	const [full, setFull] = useState<boolean | null>(null);
	useEffect(() => {
		void window.coder.getSettings(harness).then((settings) => setFull(settings.toolMode === 'auto'));
	}, [harness]);
	return (
		<Switch
			checked={full ?? false}
			disabled={full === null}
			onCheckedChange={(checked) => {
				setFull(checked);
				void window.coder
					.getSettings(harness)
					.then((settings) => window.coder.saveSettings({ ...settings, toolMode: checked ? 'auto' : 'coding' }))
					.catch(() => setFull(!checked));
			}}
			aria-label={t('settings.coding.fullAccess')}
		/>
	);
}
