import { useEffect, useRef, useState } from 'react';
import i18next from 'i18next';
import { renderAsync } from 'docx-preview';
import { handleExternalLinkClick } from '@/lib/external-links';

export function DocxViewer({ path, revision, zoom }: { readonly path: string; readonly revision: number; readonly zoom?: number }): React.JSX.Element {
	const ref = useRef<HTMLDivElement>(null);
	const [error, setError] = useState('');

	useEffect(() => {
		let active = true;
		setError('');
		void window.agent.readWorkspaceAsset(path)
			.then(async ({ data }) => {
				const page = document.createElement('div');
				await renderAsync(data, page, undefined, { useBase64URL: true, renderAltChunks: false });
				if (active) ref.current?.replaceChildren(...page.childNodes);
			})
			.catch((cause: unknown) => {
				if (active) setError(cause instanceof Error ? cause.message : i18next.t('workspaceSidebar.fileError', 'Unable to open file.'));
			});
		return () => { active = false; };
	}, [path, revision]);

	return error
		? <p className="p-4 text-sm text-destructive" role="alert">{error}</p>
		: <div ref={ref} className="min-h-0 flex-1 overflow-auto [&>.docx-wrapper]:min-h-full [&>.docx-wrapper]:pt-20!" style={{ zoom }} onClick={(event) => {
			const href = (event.target as Element).closest('a')?.getAttribute('href');
			if (href) handleExternalLinkClick(event, href);
		}} />;
}
