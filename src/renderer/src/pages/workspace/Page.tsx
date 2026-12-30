import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import type { WorkspaceReader } from '@shared/app_types';
import { PageContainer, Split } from '@/components/app/base/page';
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
	return (
		<PageContainer className="overflow-hidden text-foreground">
			<Split overlayNavigation navigationClassName="bg-(--app-sidebar-background)" sidebar={sidebar} sidebarLabel={t('workspaceSidebar.files', 'Workspace files')} navigationContent={<WorkspaceBreadcrumb entries={files} path={selectedFile?.path ?? ''} onFileSelect={openFile} />}>
				{viewer}

			</Split>
		</PageContainer>
	);
}
