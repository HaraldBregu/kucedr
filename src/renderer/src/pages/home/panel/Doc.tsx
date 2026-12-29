import { useEffect, useState, type CSSProperties, type ReactElement } from 'react';
import { X } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import type { WorkspaceReader } from '@shared/app_types';
import { Button } from '@/components/ui/button';
import { ResizableHandle, ResizablePanel } from '@/components/ui/resizable';
import { cn } from '@/lib/utils';
import { WorkspaceViewer } from '@/pages/workspace/Viewer';

export function ChatDoc({
	file,
	onOpen,
	onClose,
}: {
	readonly file: WorkspaceTreeEntry;
	readonly onOpen: (file: WorkspaceTreeEntry) => void;
	readonly onClose: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const [wide, setWide] = useState(false);
	const [reader, setReader] = useState<WorkspaceReader>({ theme: 'system', font: 'system', headingFont: 'body', size: 13 });
	useEffect(() => {
		void window.app.getWorkspaceWideContent().then(setWide);
		void window.app.getWorkspaceReader().then(setReader);
	}, []);
	return (
		<>
		<ResizableHandle aria-label={t('chat.panel.docResize', 'Resize document sidebar')} />
		<ResizablePanel id="home-chat-doc" defaultSize={384} minSize={240} groupResizeBehavior="preserve-pixel-size" className="min-w-0">
		<aside
			id="chat-doc"
			aria-label={file.name}
			className={cn('relative flex h-full flex-col bg-sidebar text-sidebar-foreground', reader.theme === 'system' && '[&_[data-slot=workspace-content]]:[--bg:var(--sidebar)]!')}
		>
			<div
				className="absolute inset-x-0 top-0 z-30 flex h-12 items-center justify-between gap-2 bg-sidebar px-2.5"
				style={{ WebkitAppRegion: 'drag' } as CSSProperties}
			>
				<span className="min-w-0 truncate px-1.5 text-xs font-medium" title={file.path}>
					{file.name}
				</span>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					aria-label={t('common.close', 'Close')}
					title={t('common.close', 'Close')}
					className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
					style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
					onClick={onClose}
				>
					<X className="size-4" strokeWidth={1.8} />
				</Button>
			</div>
			<WorkspaceViewer
				key={file.path}
				file={file}
				onFileSelect={onOpen}
				wide={wide}
				onWideChange={(next) => {
					setWide(next);
					void window.app.setWorkspaceWideContent(next);
				}}
				reader={reader}
				onReaderChange={(next) => {
					setReader(next);
					void window.app.setWorkspaceReader(next);
				}}
			/>
		</aside>
		</ResizablePanel>
		</>
	);
}
