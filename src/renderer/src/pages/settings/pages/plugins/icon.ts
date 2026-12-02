import { useEffect, useState } from 'react';

const loaded = new Map<string, Promise<string>>();

// Catalog icons are https URLs the window may not fetch itself, so they load through the main process.
export function useIcon(src: string | undefined): string | undefined {
	const remote = Boolean(src?.startsWith('https:'));
	const [icon, setIcon] = useState<{ src: string; data: string }>();

	useEffect(() => {
		if (!src || !remote) return;
		let cancelled = false;
		if (!loaded.has(src)) loaded.set(src, window.app.remoteImage(src));
		loaded.get(src)!.then(
			(data) => {
				if (!cancelled) setIcon({ src, data });
			},
			() => loaded.delete(src)
		);
		return () => {
			cancelled = true;
		};
	}, [src, remote]);

	if (!remote) return src;
	return icon && icon.src === src ? icon.data : undefined;
}
