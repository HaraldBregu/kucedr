import { useState } from 'react';
import { ImageIcon } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { REMOTE_IMAGES_OFF } from '@shared/remote';
import { Button } from '@/components/ui/button';
import { isRemoteUrl } from '@/lib/remote';
import { libraryFileUrl } from '@/pages/library/url';

export function RemoteImage({ src, alt }: { readonly src?: string; readonly alt?: string }): React.JSX.Element {
	const { t } = useTranslation();
	const [loaded, setLoaded] = useState<{ src: string; data: string }>();
	const [state, setState] = useState<'idle' | 'loading' | 'failed' | 'off'>('idle');
	if (!src || !isRemoteUrl(src)) {
		const local = src?.startsWith('/') ? libraryFileUrl(src) : src;
		return local && /^(?:data|blob|local-resource|kucedr-app):/i.test(local) ? <img src={local} alt={alt ?? ''} /> : <>{alt || src}</>;
	}
	if (loaded?.src === src) return <img src={loaded.data} alt={alt ?? ''} />;
	const load = (): void => {
		setState('loading');
		void window.app.remoteImage(src).then(
			(data) => {
				setLoaded({ src, data });
				setState('idle');
			},
			(cause: unknown) => setState(cause instanceof Error && cause.message === REMOTE_IMAGES_OFF ? 'off' : 'failed')
		);
	};
	return (
		<Button type="button" variant="secondary" size="sm" title={src} disabled={state === 'loading'} onClick={load}>
			<ImageIcon />
			{state === 'off'
				? t('remoteImage.off', 'Remote images are off in this workspace')
				: state === 'failed'
					? t('remoteImage.failed', 'Image unavailable, try again')
					: t('remoteImage.load', 'Load image')}
		</Button>
	);
}
