import type { ReactElement, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { SettingsPageShell } from '@/pages/settings/components';
import { SidePanel } from './Side';

// A channel page: its settings in the page's own container, kept narrow, and its chat in a container of its own on the right,
// taking the width the containers beside it leave.
export function HistoryPage({
	list,
	title,
	name,
	error,
	detail,
	panel,
}: {
	readonly list: HTMLDivElement | null;
	// The settings container's navigation bar slot for its title, and that title.
	readonly title: HTMLDivElement | null;
	readonly name: string;
	readonly error: string;
	readonly detail: ReactNode;
	readonly panel: { readonly title: string; readonly children: ReactNode };
}): ReactElement {
	const { t } = useTranslation();
	return (
		<>
			{title && createPortal(<span className="min-w-0 truncate font-medium">{name}</span>, title)}
			{list &&
				createPortal(
					<SettingsPageShell className="max-w-2xl p-6 sm:p-6 [&_[data-slot=bot-row]]:rounded-lg">
						{error && (
							<p role="alert" className="px-3 text-xs text-destructive">
								{error}
							</p>
						)}
						{detail}
					</SettingsPageShell>,
					list
				)}
			<SidePanel id="home-history" minSize={240} resize={t('navigationBar.historyResize')} title={panel.title}>
				{panel.children}
			</SidePanel>
		</>
	);
}
