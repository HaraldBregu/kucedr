import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Near } from '@/components/near';
import { Skeleton } from '@/components/ui/skeleton';
import type { AppThemeData } from '@shared/app_types';
import {
	PLUGIN_SCRIPT_HEIGHT_MESSAGE,
	PLUGIN_SCRIPT_MAX_HEIGHT,
	PLUGIN_SCRIPT_MIN_HEIGHT,
	type PluginScriptInfo,
} from '../../../../shared/plugin_types';
import { pluginScriptDocument } from './document';

/** Renders a plugin script's HTML in a sandboxed frame with no network access. */
export function PluginScriptFrame({
	script,
	input,
}: {
	script: PluginScriptInfo;
	input: unknown;
}): ReactElement {
	const [theme, setTheme] = useState<AppThemeData>();
	const key = JSON.stringify(input);
	const [result, setResult] = useState<{ html?: string; error?: string }>({});
	const frame = useRef<HTMLIFrameElement>(null);
	const [height, setHeight] = useState(script.height);
	// Each frame is a page of its own, about 10 MB, so it loads when it comes near the view.
	const [near, setNear] = useState(false);
	useEffect(() => {
		const onMessage = (event: MessageEvent): void => {
			if (event.source !== frame.current?.contentWindow) return;
			const { type, height: next } = (event.data ?? {}) as { type?: unknown; height?: unknown };
			if (type === PLUGIN_SCRIPT_HEIGHT_MESSAGE && typeof next === 'number' && Number.isFinite(next)) {
				setHeight(Math.min(Math.max(Math.ceil(next), PLUGIN_SCRIPT_MIN_HEIGHT), PLUGIN_SCRIPT_MAX_HEIGHT));
			}
		};
		window.addEventListener('message', onMessage);
		return () => window.removeEventListener('message', onMessage);
	}, []);
	useEffect(() => {
		let active = true;
		const update = (next: AppThemeData): void => {
			if (active) setTheme(next);
		};
		void window.app.getThemeData().then(update, (error: unknown) => {
			if (active) setResult({ error: error instanceof Error ? error.message : String(error) });
		});
		const unsubscribe = window.app.onThemeModeChanged(update);
		return () => {
			active = false;
			unsubscribe();
		};
	}, []);
	useEffect(() => {
		if (!theme || !near) return;
		let active = true;
		window.scripts
			.render(script.name, JSON.parse(key), theme.isDark ? 'dark' : 'light')
			.then((html) => window.scripts.frame(pluginScriptDocument(html, theme)))
			.then(
				(html) => active && setResult({ html }),
				(error: unknown) =>
					active && setResult({ error: error instanceof Error ? error.message : String(error) })
			);
		return () => {
			active = false;
		};
	}, [script.name, key, theme, near]);

	if (result.error) return <p className="text-xs text-destructive">{result.error}</p>;
	if (!result.html)
		return (
			<Skeleton className={near ? 'w-full rounded-xl' : 'w-full animate-none rounded-xl'} style={{ height: script.height }}>
				<Near onNear={() => setNear(true)} />
			</Skeleton>
		);
	return (
		<iframe
			ref={frame}
			title={script.title}
			sandbox="allow-scripts"
			src={result.html}
			className="w-full border-0"
			style={{ height }}
		/>
	);
}
