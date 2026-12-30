import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, KeyRound } from '@kucedr/icons';
import { Button } from '@/components/ui/button';

type Phase = 'idle' | 'busy' | 'done';

export function McpOAuthButton({
	id,
	beforeStart,
	onDone,
}: {
	readonly id: string;
	readonly beforeStart?: () => Promise<void>;
	readonly onDone?: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [phase, setPhase] = useState<Phase>('idle');
	const [error, setError] = useState<string | null>(null);
	const [authenticated, setAuthenticated] = useState<boolean | null>(null);
	const [again, setAgain] = useState(false);

	useEffect(() => {
		let cancelled = false;
		void window.mcp.oauthStatus(id).then(
			(value) => {
				if (!cancelled) setAuthenticated(value);
			},
			() => {
				if (!cancelled) setAuthenticated(false);
			}
		);
		return () => {
			cancelled = true;
		};
	}, [id]);

	const start = async (): Promise<void> => {
		setError(null);
		setPhase('busy');
		try {
			await beforeStart?.();
			await (again ? window.mcp.oauthStart(id, true) : window.mcp.oauthStart(id));
			setAuthenticated(true);
			setPhase('done');
			onDone?.();
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
			setPhase('idle');
		}
	};

	if (phase === 'done' || authenticated) {
		return (
			<div className="flex items-center gap-1.5 text-13 text-muted-foreground">
				<Check className="size-3.5 text-primary" />
				{t('settings.mcp.authenticated', 'Authenticated')}
				<Button
					type="button"
					variant="ghost"
					size="sm"
					onClick={() => {
						setAgain(true);
						setAuthenticated(false);
						setPhase('idle');
					}}
				>
					{t('settings.mcp.reauthenticate', 'Re-authenticate')}
				</Button>
			</div>
		);
	}

	return (
		<div className="grid gap-2">
			<Button
				type="button"
				variant="outline"
				size="sm"
				disabled={phase === 'busy' || authenticated === null}
				onClick={start}
			>
				<KeyRound className="size-3.5" />
				{phase === 'busy'
					? t('settings.mcp.status.connecting', 'Connecting')
					: authenticated === null
						? t('settings.mcp.checkingAuthentication', 'Checking authentication')
						: t('settings.mcp.connectOAuth', 'Connect with OAuth')}
			</Button>
			{error && <p className="text-13 text-destructive">{error}</p>}
		</div>
	);
}
