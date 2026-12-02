import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { MissingPlugin } from '@shared/plugin_types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const KEYS: Record<string, string> = {
	textToSpeech: 'voice',
	speechToText: 'dictation',
	realtimeVoice: 'live',
	image: 'image',
	audio: 'audio',
	video: 'video',
	compact: 'compact',
};

// `<profile>.<model key>` or a plain kind, as missingPlugins reports it, to a label key.
function label(use: string): string {
	const [profile, key] = use.split('.');
	if (!key) return use;
	if (key === 'textToText') return profile === 'tasks' ? 'tasks' : 'chat';
	return KEYS[key] ?? 'chat';
}

// Offers once, before setup decides, to install the formerly bundled providers that saved settings
// still use. Nothing is changed when the user declines.
export function Move({ plugins, onDone }: { readonly plugins: readonly MissingPlugin[]; readonly onDone: () => void }): ReactElement {
	const { t } = useTranslation();
	const [busy, setBusy] = useState(false);
	const [failed, setFailed] = useState<Record<string, string>>({});
	const install = async (): Promise<void> => {
		setBusy(true);
		const errors: Record<string, string> = {};
		for (const plugin of plugins)
			await window.plugins.migrate(plugin.id).catch((error: unknown) => {
				errors[plugin.id] = error instanceof Error ? error.message : String(error);
			});
		setBusy(false);
		setFailed(errors);
		if (Object.keys(errors).length === 0) onDone();
	};
	const retry = Object.keys(failed).length > 0;
	return (
		<Dialog open onOpenChange={(open) => !open && !busy && onDone()}>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>{t('start.move.title')}</DialogTitle>
					<DialogDescription>{t('start.move.description')}</DialogDescription>
				</DialogHeader>
				<ul className="grid gap-2 text-sm">
					{plugins.map((plugin) => (
						<li key={plugin.id} className="rounded-md border px-3 py-2">
							<p className="font-medium">{plugin.title}</p>
							<p className="text-xs text-muted-foreground">
								{[...new Set(plugin.uses.map(label))].map((use) => t(`start.move.uses.${use}`)).join(', ')}
								{!plugin.on && ` · ${t('start.move.uses.off')}`}
							</p>
							{failed[plugin.id] && (
								<p role="alert" className="text-xs text-destructive">
									{failed[plugin.id]}
								</p>
							)}
						</li>
					))}
				</ul>
				<DialogFooter>
					<Button type="button" variant="outline" disabled={busy} onClick={onDone}>
						{t('start.move.later')}
					</Button>
					<Button type="button" autoFocus disabled={busy} onClick={() => void install()}>
						{busy ? t('start.move.installing') : retry ? t('start.move.retry') : t('start.move.install')}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
