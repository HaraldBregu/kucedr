import { useEffect, useState, type ReactElement } from 'react';
import { FolderOpen } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function Folder({ sessionId }: { readonly sessionId: string }): ReactElement | null {
	const { t } = useTranslation();
	const [folder, setFolder] = useState<string>();
	const [error, setError] = useState('');

	useEffect(() => {
		let active = true;
		const load = (): void =>
			void window.agent
				.getFolder(sessionId)
				.then((path) => active && setFolder(path))
				.catch(() => active && setFolder(undefined));
		setError('');
		load();
		const offSessions = window.agent.onSessionsChanged(load);
		const offWorkspaces = window.workspaces.onChanged(load);
		return () => {
			active = false;
			offSessions();
			offWorkspaces();
		};
	}, [sessionId]);

	if (!folder) return null;
	return (
		<div className="-mb-2 mr-auto mt-1 flex min-w-6 shrink-[999] items-center gap-2">
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							type="button"
							variant="ghost"
							size="xs"
							className="min-w-0 shrink justify-start gap-1 px-1.5 text-[10px] font-normal text-muted-foreground"
							aria-label={`${t('settings.workspaces.reveal')}: ${folder}`}
							onClick={() => {
								setError('');
								void window.agent.openFolder(sessionId).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
							}}
						/>
					}
				>
					<FolderOpen aria-hidden="true" />
					<span dir="rtl" className="min-w-0 truncate">
						<bdi dir="ltr">{folder}</bdi>
					</span>
				</TooltipTrigger>
				<TooltipContent className="break-all">
					{t('settings.workspaces.reveal')}: {folder}
				</TooltipContent>
			</Tooltip>
			{error && (
				<span role="alert" className="truncate text-xs text-destructive">
					{error}
				</span>
			)}
		</div>
	);
}
