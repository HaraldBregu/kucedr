import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SettingsRow } from '../../components';

export function Shared({ disabled }: { readonly disabled: boolean }): React.JSX.Element | null {
	const { t } = useTranslation();
	const [roots, setRoots] = useState<{ path: string; prefix: string }[]>([]);
	const [error, setError] = useState('');
	const fail = (reason: unknown): void =>
		setError(reason instanceof Error ? reason.message : String(reason));
	const load = (): void => {
		void window.storage.sharedRoots().then(setRoots).catch(fail);
	};
	useEffect(load, []);
	if (roots.length === 0) return null;
	return (
		<Card size="sm" className="gap-0! py-0!">
			<CardContent className="p-0!">
				<SettingsRow
					title={t('settings.storage.sync.shared')}
					description={t('settings.storage.sync.sharedDescription')}
				/>
				{roots.map((root) => (
					<SettingsRow
						key={root.path}
						title={root.prefix}
						description={root.path}
						className="grid-cols-[minmax(0,1fr)_auto] [&_p]:break-all"
						actionClassName="ml-auto w-auto justify-end"
						actions={
							<Button
								variant="outline"
								size="sm"
								disabled={disabled}
								onClick={() => {
									setError('');
									void window.win
										.confirmSwitch(
											t('settings.storage.sync.adoptConfirm', { name: root.prefix }),
											t('settings.storage.sync.adoptWarning', { name: root.prefix }),
											t('settings.storage.sync.adopt')
										)
										.then((confirmed) => (confirmed ? window.storage.adoptRoot(root.path).then(load) : undefined))
										.catch(fail);
								}}
							>
								{t('settings.storage.sync.adopt')}
							</Button>
						}
					/>
				))}
				{error && (
					<p role="alert" className="px-4 pb-3 text-sm text-destructive">
						{error}
					</p>
				)}
			</CardContent>
		</Card>
	);
}
