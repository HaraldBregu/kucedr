import type { ReactElement } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Download, X } from '@kucedr/icons';
import type { BrowserDownload } from '../../../../../shared/browser';
import { Button } from '@/components/ui/button';

export function BrowserDownloadBar({
	download,
	onAnswer,
}: {
	readonly download: BrowserDownload;
	readonly onAnswer: (answer: 'save' | 'cancel' | 'dismiss' | 'show') => void;
}): ReactElement {
	const { t } = useTranslation();
	const file = <span className="font-medium" />;
	const running = download.state === 'asking' || download.state === 'saving';
	return (
		<div role="region" aria-label={t('browserPane.blocked.download', 'Download')} className="flex shrink-0 items-center gap-2 border-b bg-muted/50 px-3 py-2 text-xs">
			<Download className="size-4 shrink-0 text-muted-foreground" />
			<p className="min-w-0 flex-1 truncate" role="status">
				{download.state === 'asking' ? (
					<Trans
						i18nKey={download.site ? 'browserPane.download.askFrom' : 'browserPane.download.ask'}
						values={{ name: download.file, site: download.site }}
						components={{ file }}
					/>
				) : download.state === 'saving' ? (
					<Trans i18nKey="browserPane.download.saving" values={{ name: download.file }} components={{ file }} />
				) : download.state === 'done' ? (
					<Trans i18nKey="browserPane.download.saved" values={{ name: download.file }} components={{ file }} />
				) : (
					<Trans i18nKey="browserPane.download.failed" values={{ name: download.file }} components={{ file }} />
				)}
			</p>
			{download.progress === undefined ? null : (
				<span aria-hidden="true" className="shrink-0 tabular-nums text-muted-foreground">
					{Math.round(download.progress * 100)}%
				</span>
			)}
			{download.sha256 ? (
				<code className="shrink-0 select-all text-muted-foreground" title={`SHA-256 ${download.sha256}`}>
					{download.sha256.slice(0, 12)}…
				</code>
			) : null}
			{download.state === 'asking' ? (
				<Button type="button" size="sm" onClick={() => onAnswer('save')}>
					{t('common.download', 'Download')}
				</Button>
			) : null}
			{download.retry ? (
				<Button type="button" size="sm" onClick={() => onAnswer('save')}>
					{t('browserPane.retry')}
				</Button>
			) : null}
			{download.state === 'done' ? (
				<Button type="button" size="sm" variant="ghost" onClick={() => onAnswer('show')}>
					{t('browserPane.download.show', 'Show in folder')}
				</Button>
			) : null}
			<Button
				type="button"
				size="icon-sm"
				variant="ghost"
				aria-label={running ? t('browserPane.download.cancel', 'Cancel download') : t('common.close', 'Close')}
				title={running ? t('browserPane.download.cancel', 'Cancel download') : t('common.close', 'Close')}
				onClick={() => onAnswer(running ? 'cancel' : 'dismiss')}
			>
				<X />
			</Button>
		</div>
	);
}
