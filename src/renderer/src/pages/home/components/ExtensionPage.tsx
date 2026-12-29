import { useEffect, useRef, type ReactElement } from 'react';
import { X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { APP_RESOURCE_SCHEME } from '@shared/schemes';
import { Button } from '@/components/ui/button';

/** An app opened in extension mode, inside the home page. */
export interface OpenExtension {
	readonly id: string;
	readonly title: string;
	readonly entry: string;
	readonly icon?: string;
}

interface ExtensionPageProps {
	readonly extension: OpenExtension;
	readonly onClose: () => void;
}

export function ExtensionPage({ extension, onClose }: ExtensionPageProps): ReactElement {
	const { t } = useTranslation();
	const frameRef = useRef<HTMLIFrameElement>(null);
	const { id } = extension;

	useEffect(() => {
		const onMessage = (event: MessageEvent): void => {
			const frame = frameRef.current?.contentWindow;
			const { kucedrStore, op, key, value } = event.data ?? {};
			if (!frame || event.source !== frame || typeof kucedrStore !== 'number') return;
			const result =
				op === 'get'
					? window.apps.getStoreValue(id, key)
					: op === 'set'
						? window.apps.setStoreValue(id, key, value)
						: op === 'delete'
							? window.apps.deleteStoreValue(id, key)
							: Promise.reject(new Error('Unknown store operation.'));
			result.then(
				(value) => frame.postMessage({ kucedrStore, value }, '*'),
				(error: unknown) => frame.postMessage({ kucedrStore, error: String(error) }, '*')
			);
		};
		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	}, [id]);

	return (
		<section
			aria-label={extension.title}
			className="flex min-h-0 min-w-0 flex-1 flex-col bg-background text-foreground"
		>
			<header className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
				<h2 className="truncate text-sm font-medium">{extension.title}</h2>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					onClick={onClose}
					aria-label={t('common.close')}
				>
					<X className="size-4" />
				</Button>
			</header>
			<iframe
				ref={frameRef}
				key={extension.id}
				title={extension.title}
				src={`${APP_RESOURCE_SCHEME}://${extension.id}/${extension.entry}`}
				sandbox="allow-scripts allow-downloads"
				className="min-h-0 w-full flex-1 border-0 bg-white"
			/>
		</section>
	);
}
