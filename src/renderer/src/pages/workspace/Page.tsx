import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import type { WorkspaceReader } from '@shared/app_types';
import { Panel, Separator, useDefaultLayout } from 'react-resizable-panels';
import { PageContainer, Split } from '@/components/app/base/page';
import { ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { useChatSession } from '@/contexts/chat-session';
import { useKept } from '@/hooks/kept';
import { useIsMobile } from '@/hooks/use-mobile';
import { APP_EVENTS } from '@/lib/events';
import { openBrowser } from '@/pages/home/browser/open';
import { BrowserPane } from '@/pages/home/browser/Pane';
import { useBrowserTabs } from '@/pages/home/browser/state';
import { platform } from '@/lib/platform';
import { scoped } from '@/spaces/scoped';
import { useSpaces } from '@/spaces/context';
import { WorkspaceSidebar } from './Sidebar';
import { WorkspaceViewer } from './Viewer';
import { WorkspaceBreadcrumb } from './Breadcrumb';

const SELECTED_FILE_KEY = 'workspace-selected-file';

// The workspace of the file each entry of the window's history names. It outlives the page, which a workspace switch mounts again.
const shown = new Map<string, string>();

export default function WorkspacePage(): React.JSX.Element {
	const { t } = useTranslation();
	const location = useLocation();
	const navigate = useNavigate();
	const navigationType = useNavigationType();
	const [files, setFiles] = useState<WorkspaceTreeEntry[]>([]);
	const [wide, setWide] = useState(false);
	const [reader, setReader] = useState<WorkspaceReader>({ theme: 'system', font: 'system', headingFont: 'body', size: 13 });
	const { sessionId } = useChatSession();
	const browser = useBrowserTabs();
	const [browserHidden, setBrowserHidden] = useKept('workspace-browser-hidden', true);
	const [, setChatBrowserHidden] = useKept('home-browser-hidden', false);
	const browserAlive = browser.tabs.length > 0;
	const browserWasAlive = useRef(false);
	const browserOpen = browserAlive && !browserHidden && !browser.detached;
	const browserCovers = useIsMobile('(max-width: 999px)');
	const browserSide = browserOpen && !browserCovers;
	const panelIds = useMemo(() => ['workspace-files', ...(browserSide ? ['workspace-browser'] : [])], [browserSide]);
	const browserLayout = useDefaultLayout({ id: 'workspace-browser', onlySaveAfterUserInteractions: true, panelIds });
	useEffect(() => {
		if (browserWasAlive.current && !browserAlive) {
			setBrowserHidden(true);
			setChatBrowserHidden(false);
		}
		browserWasAlive.current = browserAlive;
	}, [browserAlive, setBrowserHidden, setChatBrowserHidden]);
	useEffect(() => {
		const show = (event: Event): void => {
			// Asked for on the way to the chat, from Settings open over this page.
			if (!window.location.hash.startsWith('#/workspace')) return;
			event.preventDefault();
			setBrowserHidden(false);
			if (!browserAlive) setChatBrowserHidden(true);
			const url = event instanceof CustomEvent && typeof event.detail === 'string' ? event.detail : undefined;
			void openBrowser(sessionId, url).catch(() => undefined);
		};
		window.addEventListener(APP_EVENTS.showBrowser, show);
		return () => window.removeEventListener(APP_EVENTS.showBrowser, show);
	}, [sessionId, browserAlive, setBrowserHidden, setChatBrowserHidden]);
	const flushRef = useRef<() => Promise<void>>(null);
	const initialized = useRef(false);
	const { current } = useSpaces();
	const foreign = (shown.get(location.key) ?? current) !== current;
	const file = foreign ? null : new URLSearchParams(location.search).get('file');
	const path = file && platform === 'win' ? file.replaceAll('\\', '/') : file;
	const pending = [...files];
	let selectedFile: WorkspaceTreeEntry | null = path ? { type: 'file', path, name: path.split(/[\\/]/).pop() ?? path } : null;
	while (pending.length > 0 && path) {
		const entry = pending.pop()!;
		if (entry.path === path && entry.type === 'file') { selectedFile = entry; break; }
		if (entry.children) pending.push(...entry.children);
	}
	const selectFile = useCallback((file: WorkspaceTreeEntry, replace = false) => {
		if (file.path === path) return;
		const search = new URLSearchParams({ file: file.path }).toString();
		navigate({ pathname: '/workspace', search: `?${search}` }, { replace });
	}, [navigate, path]);
	const openFile = useCallback((file: WorkspaceTreeEntry) => {
		void (flushRef.current?.() ?? Promise.resolve()).then(() => selectFile(file), () => undefined);
	}, [selectFile]);
	useEffect(() => {
		if (!foreign) shown.set(location.key, current);
	}, [foreign, location.key, current]);
	useEffect(() => {
		if (initialized.current && !foreign) return;
		initialized.current = true;
		const saved = localStorage.getItem(scoped(SELECTED_FILE_KEY));
		if (!path && saved && (foreign || navigationType !== 'POP' || location.key === 'default')) selectFile({ type: 'file', path: saved, name: saved.split(/[\\/]/).pop() ?? saved }, true);
		else if (foreign) navigate('/workspace', { replace: true });
	}, [foreign, location.key, navigate, navigationType, path, selectFile]);
	useEffect(() => {
		void window.app.getWorkspaceWideContent().then(setWide);
	}, []);
	const handleWideChange = useCallback((next: boolean) => {
		setWide(next);
		void window.app.setWorkspaceWideContent(next);
	}, []);
	useEffect(() => {
		if (path) localStorage.setItem(scoped(SELECTED_FILE_KEY), path);
	}, [path]);
	useEffect(() => {
		void window.app.getWorkspaceReader().then(setReader);
	}, []);
	const handleReaderChange = useCallback((next: WorkspaceReader) => {
		setReader(next);
		void window.app.setWorkspaceReader(next);
	}, []);
	const handleFilesLoaded = useCallback((next: WorkspaceTreeEntry[]) => setFiles(next), []);
	const sidebar = <WorkspaceSidebar onFileSelect={openFile} onFilesLoaded={handleFilesLoaded} onEntryRenamed={(sourcePath, nextPath) => {
		if (!path) return;
		if (path === sourcePath) selectFile({ type: 'file', path: nextPath, name: nextPath.split(/[\\/]/).pop() ?? nextPath }, true);
		else if (path.startsWith(`${sourcePath}/`) || path.startsWith(`${sourcePath}\\`)) selectFile({ type: 'file', path: `${nextPath}/${path.slice(sourcePath.length + 1)}`, name: selectedFile?.name ?? '' }, true);
	}} onEntryDeleted={(deletedPath) => {
		if (path && (path === deletedPath || path.startsWith(`${deletedPath}/`) || path.startsWith(`${deletedPath}\\`))) {
			localStorage.removeItem(scoped(SELECTED_FILE_KEY));
			navigate('/workspace', { replace: true });
		}
	}} selectedPath={path} beforeEntryChange={() => flushRef.current?.() ?? Promise.resolve()} />;
	const viewer = <WorkspaceViewer ref={flushRef} key={path} file={selectedFile} onFileSelect={openFile} wide={wide} onWideChange={handleWideChange} reader={reader} onReaderChange={handleReaderChange} />;
	const browserPane = browserOpen ? <BrowserPane {...browser} onClose={() => setBrowserHidden(true)} /> : null;
	return (
		<PageContainer className="overflow-hidden text-foreground">
			<ResizablePanelGroup orientation="horizontal" defaultLayout={browserLayout.defaultLayout} onLayoutChanged={browserLayout.onLayoutChanged}>
				<ResizablePanel id="workspace-files" minSize={browserSide ? 600 : 0} className="min-w-0">
					<Split overlayNavigation navigationClassName="bg-(--app-sidebar-background)" sidebar={sidebar} sidebarLabel={t('workspaceSidebar.files', 'Workspace files')} navigationContent={<WorkspaceBreadcrumb entries={files} path={selectedFile?.path ?? ''} onFileSelect={openFile} />}>
						{viewer}
						{browserCovers && browserPane ? <div className="absolute inset-0 z-40 bg-background">{browserPane}</div> : null}
					</Split>
				</ResizablePanel>
				{browserSide ? (
					<>
						<Separator
							aria-label={t('browserPane.resize', 'Resize browser')}
							className="relative w-px shrink-0 bg-border outline-none after:absolute after:inset-y-0 after:-left-1 after:w-2 hover:bg-ring focus-visible:bg-ring"
						/>
						<Panel id="workspace-browser" defaultSize="45%" minSize={320} className="min-w-0">
							{browserPane}
						</Panel>
					</>
				) : null}
			</ResizablePanelGroup>
		</PageContainer>
	);
}
