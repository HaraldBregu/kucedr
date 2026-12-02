import { useEffect, useRef, useState } from 'react';
import { renderAsync } from 'docx-preview';

export function DocxViewer({ src, zoom }: { readonly src: string; readonly zoom?: number }): React.JSX.Element {
	const ref = useRef<HTMLDivElement>(null);
	const [error, setError] = useState('');

	useEffect(() => {
		let active = true;
		setError('');
		void fetch(src)
			.then((response) => response.blob())
			.then((blob) => (active && ref.current ? renderAsync(blob, ref.current, undefined, { useBase64URL: true }) : undefined))
			.catch((cause: unknown) => {
				if (active) setError(cause instanceof Error ? cause.message : 'Unable to open file.');
			});
		return () => { active = false; };
	}, [src]);

	return error
		? <p className="p-4 text-sm text-destructive" role="alert">{error}</p>
		: <div ref={ref} className="min-h-0 flex-1 overflow-auto" style={{ zoom }} />;
}
