import { useEffect, useState } from 'react';
import { FileImageIcon } from '@kucedr/icons';

export function Preview({
	file,
	path,
	name,
	mimeType,
}: {
	readonly file?: File;
	readonly path?: string;
	readonly name?: string;
	readonly mimeType?: string;
}): React.JSX.Element {
	const [url, setUrl] = useState<string>();

	useEffect(() => {
		if (typeof URL.createObjectURL !== 'function') return;
		let active = true;
		let previewUrl: string | undefined;
		setUrl(undefined);
		if (file && (!path || file.size > 0)) {
			previewUrl = URL.createObjectURL(file);
			setUrl(previewUrl);
		} else if (path) {
			void window.agent
				.readPromptFile(path)
				.then((bytes) => {
					if (!active) return;
					previewUrl = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mimeType }));
					setUrl(previewUrl);
				})
				.catch(() => undefined);
		}
		return () => {
			active = false;
			if (previewUrl) URL.revokeObjectURL(previewUrl);
		};
	}, [file, path, mimeType]);

	return url ? <img src={url} alt={file?.name ?? name ?? ''} /> : <FileImageIcon />;
}
