import type { CSSProperties, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { failed } from './failed';
import type { Live } from './live';
import { menu } from './menu';
import { time } from './time';
import type { Block } from './track';

// The dot before a command: green when it went well, red when it failed, hollow while it runs, and faint when its end is not
// known. It tells more on hover, and its click opens the command's menu.
export function Dot({ live, block, running, style }: { readonly live: Live; readonly block: Block; readonly running: boolean; readonly style: CSSProperties }): ReactElement {
	const { t } = useTranslation();
	const state = running
		? t('terminal.running', 'Running')
		: failed(block)
			? t('terminal.failed', { code: block.code, defaultValue: 'Failed with exit code {{code}}' })
			: block.code === undefined
				? t('terminal.ended', 'Ended')
				: t('terminal.done', 'Done');
	const details = [
		state,
		block.started !== undefined && new Date(block.started).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
		block.took !== undefined && time(block.took),
		block.folder,
	];
	return (
		<button
			type="button"
			tabIndex={-1}
			title={details.filter(Boolean).join(' · ')}
			aria-label={`${block.text}: ${state}`}
			className="pointer-events-auto absolute left-0 flex w-4 items-center justify-center"
			style={style}
			onMouseDown={(event) => event.preventDefault()}
			onClick={() => menu(live, t, block)}
		>
			<span
				className={cn(
					'size-1.5 rounded-full',
					running ? 'border border-foreground/60' : failed(block) ? 'bg-destructive' : block.code === undefined ? 'bg-foreground/25' : 'bg-emerald-600 dark:bg-emerald-400'
				)}
			/>
		</button>
	);
}
