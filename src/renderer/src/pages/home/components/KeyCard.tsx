import { useEffect, useState, type ReactElement } from 'react';
import { KeyRound, LoaderCircle } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { PublicProvider } from '@shared/provider_types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SignIn } from '@/components/app/SignIn';
import { useAuth } from '@/contexts/AuthContext';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';

export function KeyCard({
	providerId,
	onSaved,
}: {
	readonly providerId: string;
	readonly onSaved: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const [provider, setProvider] = useState<Pick<PublicProvider, 'name' | 'authentication'>>();
	const [key, setKey] = useState('');
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	useEffect(() => {
		void Promise.all([window.provider.getModelProviders(), window.provider.list('models')])
			.then(([catalogue, stored]) =>
				setProvider([...catalogue, ...stored].find((item) => item.id === providerId))
			)
			.catch(() => undefined);
	}, [providerId]);
	const name = provider?.name ?? providerId;
	const account = provider?.authentication === 'account';
	const signIn = account || provider?.authentication === 'eulogin';
	const { state, localOnly } = useAuth();
	const signedIn = state.status === 'signedIn' && !localOnly;
	const [signInOpen, setSignInOpen] = useState(false);
	useEffect(() => {
		if (!signInOpen || !signedIn) return;
		setSignInOpen(false);
		onSaved();
	}, [signInOpen, signedIn, onSaved]);

	const save = async (): Promise<void> => {
		if (account) {
			setSignInOpen(true);
			return;
		}
		setSaving(true);
		setError(null);
		try {
			if (signIn) await window.provider.login(providerId);
			else {
				const baseUrl =
					providerId === CUSTOM_PROVIDER_ID
						? (await window.provider.list('models')).find((item) => item.id === providerId)?.baseUrl
						: undefined;
				const saved = await window.provider.set({
					kind: 'models',
					id: providerId,
					apiKey: key.trim(),
					...(baseUrl ? { baseUrl } : {}),
				});
				if (!saved) return;
			}
			setKey('');
			onSaved();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
		} finally {
			setSaving(false);
		}
	};

	return (
		<Card className="w-full max-w-2xl gap-0 border-border/70 bg-card py-0 shadow-sm">
			<CardHeader className="flex flex-row items-start gap-3 px-4 pt-4 pb-2">
				<div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
					<KeyRound className="size-4" aria-hidden="true" />
				</div>
				<div className="min-w-0 space-y-1">
					<CardTitle className="break-words text-sm">
						{t(signIn ? 'chat.key.signInTitle' : 'chat.key.title', { name })}
					</CardTitle>
					<p className="text-xs text-muted-foreground">
						{t(signIn ? 'chat.key.signInDescription' : 'chat.key.description', { name })}
					</p>
				</div>
			</CardHeader>
			<CardContent className="space-y-3 px-4 pb-4 pl-16 text-sm">
				<form
					className="flex flex-wrap items-center gap-2"
					onSubmit={(event) => {
						event.preventDefault();
						void save();
					}}
				>
					{!signIn && (
						<Input
							type="password"
							autoComplete="off"
							value={key}
							onChange={(event) => setKey(event.target.value)}
							placeholder={t('chat.key.placeholder')}
							aria-label={t('chat.key.placeholder')}
							className="h-8 min-w-0 flex-1"
						/>
					)}
					<Button type="submit" size="sm" disabled={saving || (!signIn && !key.trim())}>
						{saving && <LoaderCircle className="animate-spin" aria-hidden="true" />}
						{t(signIn ? 'chat.key.signIn' : 'chat.key.save')}
					</Button>
				</form>
				{!signIn && <p className="text-xs text-muted-foreground">{t('chat.key.where')}</p>}
				{error && (
					<p role="alert" className="text-xs text-destructive">
						{error}
					</p>
				)}
			</CardContent>
			<SignIn open={signInOpen && !signedIn} onOpenChange={setSignInOpen} />
		</Card>
	);
}
