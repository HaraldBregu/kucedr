import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingAccount, CodingHarnessInfo } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { openExternalUrl } from '@/lib/external-links';
import { CodingSavedKeys } from './Saved';

export function CodingApiKey({
	harness,
	onCancel,
	onSave,
}: {
	readonly harness: CodingHarnessInfo | null;
	readonly onCancel: () => void;
	readonly onSave: (harness: CodingHarnessInfo, key: string, provider?: string) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [key, setKey] = useState('');
	const [saved, setSaved] = useState<CodingAccount[]>([]);
	useEffect(() => {
		if (harness) void window.coder.savedKeys().then(setSaved, () => setSaved([]));
	}, [harness]);
	const close = (): void => {
		setKey('');
		onCancel();
	};

	return (
		<Dialog open={harness !== null} onOpenChange={(open) => !open && close()}>
			{harness && (
				<DialogContent>
					<form
						className="grid gap-4"
						onSubmit={(event) => {
							event.preventDefault();
							onSave(harness, key.trim());
							setKey('');
						}}
					>
						<DialogHeader>
							<DialogTitle>{t('settings.coding.apiKeyTitle', { name: harness.name })}</DialogTitle>
							<DialogDescription>{t('settings.coding.apiKeyDescription', { name: harness.name })}</DialogDescription>
						</DialogHeader>
						<CodingSavedKeys
							saved={saved.filter(
								(account) => !harness.providers || harness.providers.includes(account.id)
							)}
							onPick={(provider) => {
								onSave(harness, '', provider);
								setKey('');
							}}
						/>
						<div className="grid gap-1.5">
							<Label htmlFor="coding-api-key">{t('settings.coding.apiKey')}</Label>
							<Input
								id="coding-api-key"
								autoComplete="off"
								autoFocus
								spellCheck={false}
								type="password"
								value={key}
								onChange={(event) => setKey(event.target.value)}
							/>
							{harness.apiKeyUrl ? (
								<Button
									type="button"
									variant="link"
									className="h-auto justify-start p-0"
									onClick={() => void openExternalUrl(harness.apiKeyUrl ?? '')}
								>
									{t('settings.coding.getApiKey')}
								</Button>
							) : null}
						</div>
						<DialogFooter>
							<Button type="button" variant="outline" onClick={close}>
								{t('common.cancel')}
							</Button>
							<Button type="submit" disabled={!key.trim()}>
								{t('common.save')}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			)}
		</Dialog>
	);
}
