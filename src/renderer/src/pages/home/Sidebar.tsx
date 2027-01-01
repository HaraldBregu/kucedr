import { lazy, Suspense, useCallback, useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BoardStickyNote, Briefcase, ChevronRight, LayoutPanelLeft, Library, ListChecks, MoreVertical, Pin, PinOff, Plus, SquareTerminal } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { SPLIT_ITEM_ACTIVE_CLASS, SPLIT_ITEM_CLASS } from '@/components/app/base/page';
import { AppSidebarFooter } from '@/components/app/SidebarFooter';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useConfirmation } from '@/components/ui/confirmation';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { Input } from '@/components/ui/input';
import {
	SidebarContext,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DEFAULT_CHAT_SESSION_ID, useChatSession } from '@/contexts/chat-session';
import type { AgentSessionSummary } from '@/lib/compat';
import { html } from '@/lib/html';
import { cn } from '@/lib/utils';
import { playSound } from '@/lib/sounds/play';
import { CHAT_TITLE_MAX, type ChatCategories } from '@shared/agent_types';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import type { OpenExtension } from './components/ExtensionPage';
import { scoped } from '@/spaces/scoped';
import { useSpaces } from '@/spaces/context';
import { moveDrafts } from '@/spaces/drafts';
import { listChats } from './chats';
import { Spaces } from './Spaces';
import { Bots } from './bots/Bots';
import { BoardModal } from '@/board/Modal';
import { Rows } from './Rows';
import { ChatIcon } from './bots/Kind';
import { forgetDraft } from './draft/forget';
import { stored } from './stored';
import { transcript } from './transcript';
import { useFreshChat } from '@/chat/fresh';
import { openChat } from '@/chat/open';
import { isChatPath } from '@/chat/path';
import { APP_EVENTS } from '@/lib/events';
import { useTasks } from '@/hooks/tasks';
import { taskIcon } from '@/pages/tasks/icon';
import { taskStart } from '@/pages/tasks/start';
import { taskStarts } from '@/pages/tasks/starts';
import { describeTriggers } from '@/pages/home/bots/triggers/summary';
import { choose } from './browser/choose';
import { useShells } from './terminal/context';
import { slot } from './terminal/slot';

const TaskForm = lazy(() => import('@/pages/tasks/Form'));

const SESSION_MIME = 'application/x-chat-session';
const syncedCategories = new Map<string, string | null>();

interface ChatCategory {
	readonly id: string;
	readonly name: string;
}

interface HomeSidebarProps {
	readonly refreshKey: string;
	readonly openExtension: OpenExtension | null;
}

export function HomeSidebar({ refreshKey, openExtension }: HomeSidebarProps): ReactElement {
	const { t } = useTranslation();
	const { confirm, dialog } = useConfirmation();
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const sidebar = useContext(SidebarContext);
	// The collapsed sidebar shows a section's items in a card on hover.
	const rail = sidebar?.state === 'collapsed' && !sidebar.isMobile;
	const libraryOpen = pathname === '/library';
	const { sessionId, setSessionId, setSessionTitle } = useChatSession();
	const freshChat = useFreshChat();
	const [sessions, setSessions] = useState<AgentSessionSummary[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(false);
	const [actionError, setActionError] = useState('');
	const [editingSessionId, setEditingSessionId] = useState<string>();
	const [editingTitle, setEditingTitle] = useState('');
	const [compactingSessionId, setCompactingSessionId] = useState<string>();
	const [pendingAction, setPendingAction] = useState<{ id: string; title: string }>();
	const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
	const [selectionAnchor, setSelectionAnchor] = useState<string>();
	const [categories, setCategories] = useState<ChatCategory[]>([]);
	const [assignments, setAssignments] = useState<Record<string, string>>({});
	const [collapsed, setCollapsed] = useState<string[]>([]);
	const tasks = useTasks(rail || !collapsed.includes('tasks'));
	const [newTask, setNewTask] = useState(false);
	const [board, setBoard] = useState(false);
	const [categoriesLoaded, setCategoriesLoaded] = useState(false);
	const savedCategories = useRef<string>(undefined);
	const [editingCategoryId, setEditingCategoryId] = useState<string>();
	const [dropTarget, setDropTarget] = useState<string>();
	const [undo, setUndo] = useState<{ action: 'archive' | 'delete'; ids: string[]; workspace?: string }>();
	const undone = useRef(false);
	const [deleted, setDeleted] = useState<string[]>([]);
	const { current: currentWorkspace, workspaces, select: selectWorkspace } = useSpaces();
	const shells = useShells();
	const terminalShown = shells.open && isChatPath(pathname);
	const holdTerminals = useCallback(
		(node: HTMLDivElement | null): void => {
			if (node) node.appendChild(slot(currentWorkspace, 'list'));
		},
		[currentWorkspace]
	);
	const otherWorkspaces = workspaces.filter((workspace) => workspace.id !== currentWorkspace && !workspace.missing);
	const workspaceItems = otherWorkspaces.map((workspace) => ({
		id: `workspace:${workspace.id}`,
		label: t('spaces.moveTo', {
			name: workspace.id === DEFAULT_WORKSPACE ? t('spaces.personal') : workspace.name,
			defaultValue: 'Move to workspace {{name}}',
		}),
	}));

	const showCategories = useCallback(({ categories, assignments, collapsed }: ChatCategories): void => {
		savedCategories.current = JSON.stringify({ categories, assignments, collapsed });
		setCategories(categories);
		setAssignments(assignments);
		setCollapsed(collapsed);
	}, []);
	useEffect(() => {
		let active = true;
		void window.agent
			.getCategories()
			.then((saved) => {
				if (saved) return saved;
				const imported = {
					categories: stored<ChatCategory[]>('chat-categories', []),
					assignments: stored<Record<string, string>>('chat-category-assignments', {}),
					collapsed: stored<string[]>('chat-collapsed-groups', []),
				};
				return window.agent.setCategories(imported).then(() => {
					for (const key of ['chat-categories', 'chat-category-assignments', 'chat-collapsed-groups'])
						localStorage.removeItem(scoped(key));
					return imported;
				});
			})
			.then((saved) => {
				if (!active) return;
				showCategories(saved);
				setCategoriesLoaded(true);
			})
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [showCategories]);
	useEffect(() => {
		if (!categoriesLoaded) return;
		const next = JSON.stringify({ categories, assignments, collapsed });
		if (next === savedCategories.current) return;
		savedCategories.current = next;
		void window.agent.setCategories({ categories, assignments, collapsed }).catch(() => undefined);
	}, [categoriesLoaded, categories, assignments, collapsed]);
	useEffect(() => {
		if (!categoriesLoaded) return;
		for (const session of sessions) {
			if (session.workspace) continue;
			const name = categories.find((category) => category.id === assignments[session.id])?.name ?? null;
			if (syncedCategories.get(session.id) === name) continue;
			syncedCategories.set(session.id, name);
			void window.agent.categorizeSession(session.id, name).catch(() => syncedCategories.delete(session.id));
		}
	}, [categoriesLoaded, sessions, categories, assignments]);

	useEffect(() => {
		let active = true;
		const load = (): void => {
			void listChats()
				.then((nextSessions) => {
					if (!active) return;
					setError(false);
					setSessions(nextSessions);
					setLoading(false);
				})
				.catch(() => {
					if (!active) return;
					setError(true);
					setLoading(false);
				});
			const known = savedCategories.current;
			if (known === undefined) return;
			void window.agent
				.getCategories()
				.then((saved) => {
					if (!active || !saved || savedCategories.current !== known) return;
					const { categories, assignments, collapsed } = saved;
					if (JSON.stringify({ categories, assignments, collapsed }) !== known) showCategories(saved);
				})
				.catch(() => undefined);
		};
		load();
		const offSessionsChanged = window.agent.onSessionsChanged(load);

		return () => {
			active = false;
			offSessionsChanged();
		};
	}, [refreshKey, sessionId, showCategories]);

	const retrySessions = (): void => {
		setLoading(true);
		setError(false);
		void listChats()
			.then((nextSessions) => {
				setSessions(nextSessions);
				setLoading(false);
			})
			.catch(() => {
				setError(true);
				setLoading(false);
			});
	};

	const deleteError = t('settings.chatHistory.errors.delete');
	useEffect(() => {
		if (!undo) return;
		undone.current = false;
		const finish = (): void => {
			if (undo.action !== 'delete' || undone.current) return;
			for (const id of undo.ids) forgetDraft(id, undo.workspace);
			void Promise.all(
				undo.ids.map((id) => window.agent.deleteSession(id).then(() => forgetDraft(id, undo.workspace)))
			).catch(() => {
				setDeleted((current) => current.filter((id) => !undo.ids.includes(id)));
				setActionError(deleteError);
			});
		};
		const timer = window.setTimeout(() => setUndo(undefined), 6000);
		window.addEventListener('beforeunload', finish);
		return () => {
			window.clearTimeout(timer);
			window.removeEventListener('beforeunload', finish);
			finish();
		};
	}, [undo, deleteError]);

	const undoAction = (): void => {
		if (!undo) return;
		undone.current = true;
		setUndo(undefined);
		setDeleted((current) => current.filter((id) => !undo.ids.includes(id)));
		if (undo.action === 'archive')
			void Promise.all(undo.ids.map((id) => window.agent.archiveSession(id, false)))
				.then(listChats)
				.then(setSessions)
				.catch(() => setActionError(t('settings.chatHistory.errors.archive')));
	};

	const visibleSessions = sessions.filter((session) => !session.archived && !deleted.includes(session.id));
	const activeSessions = visibleSessions.filter((session) => !session.channel && session.category !== 'task');
	const currentSessionId = sessionId === DEFAULT_CHAT_SESSION_ID ? activeSessions[0]?.id : sessionId;
	const clearSelection = (): void => {
		setSelectedIds(new Set());
		setSelectionAnchor(undefined);
	};
	const selectionTargets = (session: AgentSessionSummary): AgentSessionSummary[] =>
		selectedIds.has(session.id) && selectedIds.size > 1
			? sessions.filter((item) => selectedIds.has(item.id))
			: [session];
	const confirmAction = (): void => {
		if (!pendingAction) return;
		const { id } = pendingAction;
		setPendingAction(undefined);
		setActionError('');
		setCompactingSessionId(id);
		void window.agent.compactSession(id)
			.then((result) => {
				if (result.status === 'compacted')
					window.dispatchEvent(new CustomEvent(APP_EVENTS.sessionCompacted, { detail: id }));
			})
			.catch(() => setActionError(t('settings.chatHistory.errors.compact')))
			.finally(() => setCompactingSessionId(undefined));
	};

	const deleteSessions = (targets: AgentSessionSummary[]): void => {
		const ids = targets.map((item) => item.id);
		setActionError('');
		clearSelection();
		setDeleted((current) => [...current, ...ids]);
		setUndo({ action: 'delete', ids, workspace: currentWorkspace });
		if (currentSessionId && ids.includes(currentSessionId)) freshChat();
	};

	const archiveSessions = (targets: AgentSessionSummary[]): void => {
		const ids = new Set(targets.map((item) => item.id));
		setActionError('');
		clearSelection();
		void Promise.all(targets.map((item) => window.agent.archiveSession(item.id, true)))
			.then(() => {
				setSessions((current) => current.filter((item) => !ids.has(item.id)));
				if (openChat.id && ids.has(openChat.id)) freshChat();
				setUndo({ action: 'archive', ids: [...ids] });
			})
			.catch(() => setActionError(t('settings.chatHistory.errors.archive')));
	};

	useEffect(() => {
		const session = sessions.find((item) => item.id === currentSessionId);
		if (session) {
			setSessionTitle?.(session.title.trim() || t('settings.chatHistory.untitled'), session.id);
		} else if (currentSessionId === DEFAULT_CHAT_SESSION_ID) {
			setSessionTitle?.(undefined);
		}
	}, [currentSessionId, sessions, setSessionTitle, t]);

	const togglePin = (targets: AgentSessionSummary[]): void => {
		const pinned = !targets.every((item) => item.pinned);
		const ids = new Set(targets.map((item) => item.id));
		setActionError('');
		clearSelection();
		void Promise.all(targets.map((item) => window.agent.pinSession(item.id, pinned)))
			.then(() =>
				setSessions((current) =>
					current.map((item) => (ids.has(item.id) ? { ...item, pinned } : item))
				)
			)
			.catch(() => setActionError(t('settings.chatHistory.errors.pin')));
	};

	const moveToCategory = (ids: string[], categoryId: string | undefined): void => {
		clearSelection();
		setAssignments((current) => {
			const next = { ...current };
			for (const id of ids) {
				if (categoryId) next[id] = categoryId;
				else delete next[id];
			}
			return next;
		});
	};

	const moveToWorkspace = async (ids: string[], workspaceId: string, category?: ChatCategory): Promise<void> => {
		if (!ids.length && !category) return;
		if (ids.length) {
			const workspace = workspaces.find((item) => item.id === workspaceId);
			const name = workspaceId === DEFAULT_WORKSPACE ? t('spaces.personal') : (workspace?.name ?? workspaceId);
			const confirmed = await window.win.confirmSwitch(
				t('spaces.confirmMoveTitle', { count: ids.length, name }),
				t('spaces.confirmMoveDetail'),
				t('spaces.confirmMove')
			);
			if (!confirmed) return;
		}
		const moved = new Set(ids);
		setActionError('');
		clearSelection();
		void Promise.all(ids.map((id) => window.agent.moveSession(id, workspaceId).then(() => moveDrafts([id], currentWorkspace, workspaceId))))
			.then(async () => {
				if (category) {
					const target = (await window.agent.getCategories(workspaceId)) ?? {
						categories: stored<ChatCategory[]>('chat-categories', [], workspaceId),
						assignments: stored<Record<string, string>>('chat-category-assignments', {}, workspaceId),
						collapsed: stored<string[]>('chat-collapsed-groups', [], workspaceId),
					};
					await window.agent.setCategories(
						{
							...target,
							categories: [...target.categories.filter((item) => item.id !== category.id), category],
							assignments: { ...target.assignments, ...Object.fromEntries(ids.map((id) => [id, category.id])) },
						},
						workspaceId
					);
					deleteCategory(category.id);
				} else {
					setAssignments((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !moved.has(id))));
				}
				setSessions((current) => current.filter((item) => !moved.has(item.id)));
				if (openChat.id && moved.has(openChat.id)) freshChat();
			})
			.catch(() => setActionError(t('spaces.errors.move', 'The chat could not be moved.')));
	};

	const createCategory = (ids: string[]): void => {
		const id = crypto.randomUUID();
		setCategories((current) => [...current, { id, name: t('settings.chatHistory.newCategory', 'New category') }]);
		moveToCategory(ids, id);
		setEditingCategoryId(id);
	};

	const deleteCategory = (id: string): void => {
		setCategories((current) => current.filter((category) => category.id !== id));
		setAssignments((current) => Object.fromEntries(Object.entries(current).filter(([, value]) => value !== id)));
		setCollapsed((current) => current.filter((key) => key !== id));
	};

	const startChat = (categoryId?: string): void => {
		const id = crypto.randomUUID();
		playSound('navigate');
		if (categoryId) {
			moveToCategory([id], categoryId);
			setCollapsed((current) => current.filter((key) => key !== categoryId));
		}
		setSessionId(id);
		navigate('/home');
		if (sessions.length === 0) setSessionTitle?.(t('navigationBar.newChat', 'New chat'));
		window.dispatchEvent(new Event(APP_EVENTS.focusChatInput));
	};

	// A chat of another workspace opens there, so what is written in it runs in its own workspace.
	const openElsewhere = async (id: string, workspaceId: string): Promise<void> => {
		const workspace = workspaces.find((item) => item.id === workspaceId);
		const name = workspaceId === DEFAULT_WORKSPACE ? t('spaces.personal') : (workspace?.name ?? workspaceId);
		if (!(await window.win.confirmSwitch(t('activity.switchTitle', { name }), t('activity.switchDetail')))) return;
		localStorage.setItem(scoped('chat-session-id', workspaceId), id);
		navigate('/home', { state: { workspace: workspaceId } });
		void selectWorkspace(workspaceId);
	};

	const pinnedSessions = activeSessions.filter((session) => session.pinned);
	const categoryIds = new Set(categories.map((category) => category.id));
	const recentSessions = activeSessions.filter((session) => !session.pinned && !categoryIds.has(assignments[session.id]));

	const renderGroup = (
		key: string,
		label: string,
		content: ReactNode,
		options: { className?: string; drop?: string | null; sessions?: AgentSessionSummary[] } = {}
	): ReactElement => {
		const category = categories.find((item) => item.id === key);
		const droppable = options.drop !== undefined;
		return (
			<Collapsible
				key={key}
				open={!collapsed.includes(key)}
				onOpenChange={(open) => setCollapsed((current) => (open ? current.filter((item) => item !== key) : [...current, key]))}
				className={cn('group/collapsible', options.className)}
			>
				<SidebarGroup
					className={cn('rounded-md', dropTarget === key && 'bg-sidebar-accent/60 ring-1 ring-inset ring-sidebar-ring')}
					onDragOver={(event) => {
						if (!droppable || !event.dataTransfer.types.includes(SESSION_MIME)) return;
						event.preventDefault();
						event.dataTransfer.dropEffect = 'move';
						setDropTarget(key);
					}}
					onDragLeave={(event) => {
						if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(undefined);
					}}
					onDrop={(event) => {
						const ids = event.dataTransfer.getData(SESSION_MIME);
						setDropTarget(undefined);
						if (!droppable || !ids) return;
						event.preventDefault();
						const dropped = ids.split('\n');
						const pinned = sessions.filter((session) => session.pinned && dropped.includes(session.id));
						if (pinned.length > 0) togglePin(pinned);
						moveToCategory(dropped, options.drop ?? undefined);
					}}
				>
					{category && editingCategoryId === category.id ? (
						<Input
							autoFocus
							maxLength={60}
							defaultValue={category.name}
							onKeyDown={(event) => {
								if (event.key === 'Enter') event.currentTarget.blur();
								if (event.key === 'Escape') {
									event.currentTarget.value = category.name;
									event.currentTarget.blur();
								}
							}}
							onBlur={(event) => {
								const name = event.currentTarget.value.trim();
								setEditingCategoryId(undefined);
								if (name) setCategories((current) => current.map((item) => (item.id === category.id ? { ...item, name } : item)));
							}}
							aria-label={t('common.rename', 'Rename')}
							className="h-8 border-0 bg-transparent shadow-none outline-none ring-0 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
						/>
					) : (
						<CollapsibleTrigger
							nativeButton={false}
							render={<SidebarGroupLabel className="text-sidebar-foreground transition-[margin,opacity,color,background-color] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" />}
							onDoubleClick={category ? () => setEditingCategoryId(category.id) : undefined}
							onKeyDown={(event: React.KeyboardEvent) => {
								if (category && event.key === 'F2') {
									event.preventDefault();
									setEditingCategoryId(category.id);
								}
								if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
									event.preventDefault();
									event.currentTarget.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
								}
							}}
							onContextMenu={(event: React.MouseEvent) => {
								event.preventDefault();
								const list = options.sessions ?? [];
								const picked = visibleSessions.filter((session) => selectedIds.has(session.id));
								void window.win
									.showContextMenu([
										{ id: 'new-chat', label: t('navigationBar.newChat', 'New chat') },
										{ id: 'new-category', label: t('settings.chatHistory.newCategory', 'New category') },
										...(category ? [{ id: 'rename', label: t('common.rename', 'Rename') }] : []),
										{ type: 'separator' as const },
										{ id: 'select-all', label: t('bots.selectAll', 'Select all'), enabled: list.length > 0 },
										...(picked.length
											? [
													{ id: 'archive-selected', label: t('bots.archiveSelected', { count: picked.length, defaultValue: 'Archive {{count}} selected' }) },
													{ id: 'delete-selected', label: t('bots.deleteSelected', { count: picked.length, defaultValue: 'Delete {{count}} selected' }) },
												]
											: []),
										{ type: 'separator' as const },
										{ id: 'archive-all', label: t('bots.archiveAll', 'Archive all'), enabled: list.length > 0 },
										{ id: 'delete-all', label: t('settings.chatHistory.deleteAll', 'Delete all chats'), enabled: list.length > 0 },
										...(category
											? [
													...(workspaceItems.length ? [{ type: 'separator' as const }, ...workspaceItems] : []),
													{ type: 'separator' as const },
													{ id: 'delete', label: t('settings.chatHistory.deleteCategory', 'Delete category') },
												]
											: []),
									])
									.then((action) => {
										if (category && action?.startsWith('workspace:'))
											void moveToWorkspace(
												sessions.filter((session) => assignments[session.id] === category.id).map((session) => session.id),
												action.slice(10),
												category
											);
										if (action === 'new-chat') startChat(category?.id);
										if (action === 'new-category') createCategory([]);
										if (category && action === 'rename') setEditingCategoryId(category.id);
										if (category && action === 'delete') deleteCategory(category.id);
										if (action === 'select-all') setSelectedIds(new Set(list.map((session) => session.id)));
										if (action === 'archive-selected') archiveSessions(picked);
										if (action === 'delete-selected') deleteSessions(picked);
										if (action === 'archive-all') archiveSessions(list);
										if (action === 'delete-all')
											void confirm({
												title: t('settings.chatHistory.deleteAll', 'Delete all chats'),
												description: t('settings.chatHistory.confirmDeleteCount', { count: list.length }),
												confirmLabel: t('common.delete', 'Delete'),
											}).then((confirmed) => {
												if (confirmed) deleteSessions(list);
											});
									});
							}}
						>
							<span className="truncate">{label}</span>
							<ChevronRight className="ml-auto transition-transform group-data-open/collapsible:rotate-90" />
						</CollapsibleTrigger>
					)}
					<CollapsibleContent>
						<SidebarGroupContent>{content}</SidebarGroupContent>
					</CollapsibleContent>
				</SidebarGroup>
			</Collapsible>
		);
	};

	const renderSession = (session: AgentSessionSummary, index: number, group: AgentSessionSummary[]): ReactElement => {
		const title = session.title.trim() || t('settings.chatHistory.untitled');
		const isActive = session.id === currentSessionId;
		const isCompacting = compactingSessionId === session.id;
		const isSelected = selectedIds.has(session.id);
		const select = (event: React.MouseEvent): boolean => {
			if (event.metaKey || event.ctrlKey) {
				const next = new Set(selectedIds.size || !currentSessionId ? selectedIds : [currentSessionId]);
				if (!next.delete(session.id)) next.add(session.id);
				setSelectedIds(next);
				setSelectionAnchor(session.id);
				return true;
			}
			if (event.shiftKey) {
				const anchor = group.findIndex((item) => item.id === (selectionAnchor ?? currentSessionId));
				const range = group.slice(Math.min(anchor < 0 ? index : anchor, index), Math.max(anchor, index) + 1);
				setSelectedIds(new Set(range.map((item) => item.id)));
				return true;
			}
			clearSelection();
			return false;
		};
		const openMenu = (): void => {
			if (session.workspace) return;
			const targets = selectionTargets(session);
			if (!isSelected) clearSelection();
			const isBulk = targets.length > 1;
			const allPinned = targets.every((item) => item.pinned);
			const moveCategories = categories.filter((category) => !targets.every((item) => assignments[item.id] === category.id));
			void window.win
				.showContextMenu([
					{ id: 'new-chat', label: t('navigationBar.newChat', 'New chat') },
					{ type: 'separator' as const },
					...(isBulk
						? [
								{
									id: 'selection',
									label: t('settings.chatHistory.selectedCount', { total: targets.length }),
									enabled: false,
								},
							]
						: [
								{ id: 'rename', label: t('common.rename', 'Rename') },
								{ id: 'clear', label: t('settings.chatHistory.clear') },
								...(session.harness ? [] : [{ id: 'compact', label: t('settings.chatHistory.compact') }]),
								{ id: 'open-location', label: t('navigationBar.openLocation', 'Open location') },
								{ id: 'export:md', label: t('settings.chatHistory.exportMarkdown'), enabled: !session.runStatus },
								{ id: 'export:html', label: t('settings.chatHistory.exportHtml'), enabled: !session.runStatus },
								{ id: 'export:pdf', label: t('settings.chatHistory.exportPdf'), enabled: !session.runStatus },
							]),
					...(targets.some((item) => item.channel)
						? []
						: [
								{ id: 'pin', label: allPinned ? t('common.unpin', 'Unpin') : t('common.pin', 'Pin') },
								{ type: 'separator' as const },
								...(moveCategories.length > 1
									? [
											{
												type: 'submenu' as const,
												label: t('settings.chatHistory.moveToCategory', 'Move to category'),
												items: moveCategories.map((category) => ({ id: `move:${category.id}`, label: category.name })),
											},
										]
									: moveCategories.map((category) => ({
											id: `move:${category.id}`,
											label: t('settings.chatHistory.moveTo', { name: category.name, defaultValue: 'Move to {{name}}' }),
										}))),
								...(targets.some((item) => categoryIds.has(assignments[item.id]))
									? [{ id: 'uncategorize', label: t('settings.chatHistory.removeFromCategory', 'Remove from category') }]
									: []),
								{ id: 'new-category', label: t('settings.chatHistory.moveToNewCategory', 'Move to new category') },
								...(otherWorkspaces.length > 1
									? [
											{ type: 'separator' as const },
											{
												type: 'submenu' as const,
												label: t('spaces.moveToWorkspace', 'Move to workspace'),
												items: otherWorkspaces.map((workspace) => ({
													id: `workspace:${workspace.id}`,
													label: workspace.id === DEFAULT_WORKSPACE ? t('spaces.personal') : workspace.name,
												})),
											},
										]
									: workspaceItems.length
										? [{ type: 'separator' as const }, ...workspaceItems]
										: []),
							]),
					{ type: 'separator' as const },
					{ id: 'archive', label: t('settings.chatHistory.archive') },
					{ id: 'delete', label: t('common.delete', 'Delete') },
				])
				.then((action) => {
					const ids = targets.map((item) => item.id);
					if (action === 'new-chat') startChat();
					if (action?.startsWith('move:')) moveToCategory(ids, action.slice(5));
					if (action?.startsWith('workspace:')) void moveToWorkspace(ids, action.slice(10));
					if (action === 'uncategorize') moveToCategory(ids, undefined);
					if (action === 'new-category') createCategory(ids);
					if (action === 'rename') {
						setEditingTitle(title);
						setEditingSessionId(session.id);
					}
					if (action === 'open-location') {
						void window.agent.openSessionFolder(session.id);
					}
					if (action?.startsWith('export:')) {
						const format = action.slice(7) as 'md' | 'html' | 'pdf';
						setActionError('');
						void window.agent.getLastMessages(session.id)
							.then((messages) => {
								const markdown = transcript(title, messages, {
									user: t('settings.chatHistory.exportUser'),
									assistant: t('settings.chatHistory.exportAssistant'),
								});
								return window.app.exportDocument(
									title.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'chat',
									format,
									format === 'md' ? markdown : html(title, markdown, true)
								);
							})
							.catch(() => setActionError(t('settings.chatHistory.errors.export')));
					}
					if (action === 'clear') void confirm({ title: t('settings.chatHistory.clear', 'Clear chat'), description: t('settings.chatHistory.confirmClear', { title }), confirmLabel: t('common.clear', 'Clear') }).then((confirmed) => {
						if (!confirmed) return;
						setActionError('');
						void window.agent.clearMessages(session.id)
							.then(() => window.dispatchEvent(new CustomEvent(APP_EVENTS.sessionHistoryCleared, { detail: session.id })))
							.catch(() => setActionError(t('settings.chatHistory.errors.clear')));
					});
					if (action === 'compact') setPendingAction({ id: session.id, title });
					if (action === 'pin') togglePin(targets);
					if (action === 'archive') archiveSessions(targets);
					if (action === 'delete') deleteSessions(targets);
				});
		};
		return (
			<li key={session.id} className="group/item relative flex min-w-0 items-center">
				{editingSessionId === session.id ? (
					<Input
						autoFocus
						maxLength={CHAT_TITLE_MAX}
						value={editingTitle}
						onChange={(event) => setEditingTitle(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === 'Enter') event.currentTarget.blur();
							if (event.key === 'Escape') {
								event.currentTarget.value = title;
								event.currentTarget.blur();
							}
						}}
						onBlur={(event) => {
							const nextTitle = event.currentTarget.value.trim();
							setEditingSessionId(undefined);
							if (!nextTitle || nextTitle === title) return;
									void window.agent.renameSession(session.id, nextTitle).then(() => {
										setSessions((current) =>
											current.map((item) =>
												item.id === session.id ? { ...item, title: nextTitle } : item
											)
										);
										if (isActive) setSessionTitle?.(nextTitle, session.id);
									}).catch(() => setActionError(t('settings.chatHistory.errors.rename')));
						}}
						aria-label={t('settings.chatHistory.renameTitle', { title, defaultValue: 'Rename {{title}}' })}
						className="h-8 min-w-0 flex-1 border-0 bg-transparent shadow-none outline-none ring-0 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
					/>
				) : (
					<button
						type="button"
						data-active={isActive ? '' : undefined}
						aria-current={isActive ? 'page' : undefined}
						className={cn(
							SPLIT_ITEM_CLASS,
							'min-w-0 flex-1 px-3.5 text-sidebar-foreground/70 group-hover/item:bg-sidebar-accent [&_svg]:size-3.5',
							session.channel ? 'h-auto py-1' : 'h-7',
							isActive && isChatPath(pathname) && !openExtension && !terminalShown && SPLIT_ITEM_ACTIVE_CLASS,
							isSelected && 'bg-sidebar-accent text-sidebar-accent-foreground ring-1 ring-inset ring-sidebar-ring'
						)}
						aria-pressed={isSelected ? true : undefined}
						data-run-status={session.runStatus}
						draggable={!session.channel}
						onDragStart={(event) => {
							event.dataTransfer.setData(SESSION_MIME, selectionTargets(session).map((item) => item.id).join('\n'));
							event.dataTransfer.effectAllowed = 'move';
						}}
						onDragEnd={() => setDropTarget(undefined)}
						onClick={(event) => {
							if (session.workspace && !session.channel) {
								void openElsewhere(session.id, session.workspace);
								return;
							}
							if (!session.workspace && select(event)) return;
							setSessionId(session.id);
							setSessionTitle?.(title, session.id);
							navigate('/home', { replace: isActive && isChatPath(pathname) });
							window.dispatchEvent(new Event(APP_EVENTS.showChat));
						}}
						onKeyDown={(event) => {
							if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
								event.preventDefault();
								openMenu();
								return;
							}
							if (session.workspace || (event.key !== 'Delete' && event.key !== 'Backspace')) return;
							event.preventDefault();
							deleteSessions(selectionTargets(session));
						}}
						onContextMenu={(event) => {
							event.preventDefault();
							openMenu();
						}}
					>
						{!session.channel && <ChatIcon chat={session} program={session.program} />}
						<div className="flex min-w-0 flex-col">
						{session.runStatus || isCompacting ? (
							<TextShimmer
								duration={2}
								className="truncate"
								style={
									{ '--foreground': 'var(--sidebar-foreground)' } as React.CSSProperties
								}
							>
						{isCompacting ? t('settings.chatHistory.compacting') : title}
							</TextShimmer>
						) : (
							<span className="truncate">{title}</span>
						)}
							{session.channel && <span className="text-xs text-muted-foreground">{session.account ?? session.channel}</span>}
						</div>
					</button>
				)}
				{editingSessionId !== session.id && !session.workspace && (
					<div className="absolute right-1 flex bg-sidebar-accent opacity-0 group-hover/item:opacity-100 focus-within:opacity-100 before:pointer-events-none before:absolute before:inset-y-0 before:right-full before:w-6 before:bg-linear-to-l before:from-sidebar-accent before:to-transparent">
						{!session.channel && (
							<Button
								type="button"
								variant="ghost"
								size="icon-xs"
								aria-label={session.pinned ? t('common.unpin', 'Unpin') : t('common.pin', 'Pin')}
								title={session.pinned ? t('common.unpin', 'Unpin') : t('common.pin', 'Pin')}
								onClick={() => togglePin([session])}
							>
								{session.pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
							</Button>
						)}
						<Button
							type="button"
							variant="ghost"
							size="icon-xs"
							aria-label={t('common.more', 'More')}
							title={t('common.more', 'More')}
							onClick={openMenu}
						>
							<MoreVertical className="size-3.5" />
						</Button>
					</div>
				)}
			</li>
		);
	};

	const taskRow = (task: (typeof tasks)[number]): ReactElement => {
		const Icon = taskIcon(taskStart(task));
		const path = `/tasks/${task.id}`;
		// ponytail: no bot list here, so a task started by another bot reads "another bot", not its name
		const info = [
			task.description || task.prompt,
			describeTriggers(taskStarts(task), [], t, tasks.map((item) => ({ id: item.id, text: item.prompt }))),
			task.running
				? t('settings.cron.actions.running')
				: task.disabled
					? t('settings.cron.status.disabled')
					: task.pending
						? t('settings.cron.status.pending')
						: task.lastRun?.error
							? t('settings.cron.status.failed')
							: '',
			task.nextRun && !task.disabled ? t('activity.tasks.nextRun', { time: new Date(task.nextRun).toLocaleString() }) : '',
			task.lastRun ? t('activity.tasks.lastRun', { time: new Date(task.lastRun.at).toLocaleString() }) : t('activity.tasks.neverRun'),
		].filter(Boolean);
		return (
			<li key={task.id} className="flex min-w-0">
				<Tooltip>
					<TooltipTrigger
						render={
							<button
								type="button"
								className={cn(
									SPLIT_ITEM_CLASS,
									'h-7 min-w-0 flex-1 px-3.5 text-sidebar-foreground/70 hover:bg-sidebar-accent [&_svg]:size-3.5',
									(pathname === path || pathname.startsWith(`${path}/`)) && SPLIT_ITEM_ACTIVE_CLASS
								)}
								onClick={() => {
									playSound('navigate');
									navigate(path);
								}}
							/>
						}
					>
						<Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
						{task.running ? (
							<TextShimmer duration={2} className="truncate" style={{ '--foreground': 'var(--sidebar-foreground)' } as React.CSSProperties}>
								{task.name}
							</TextShimmer>
						) : (
							<span className={cn('truncate', task.disabled && 'text-muted-foreground')}>{task.name}</span>
						)}
					</TooltipTrigger>
					<TooltipContent side="right" className="grid max-w-xs gap-1 text-left wrap-anywhere">
						<span className="font-medium">{task.name}</span>
						{info.map((line, index) => (
							<span key={index} className={cn('opacity-80', index === 0 && 'line-clamp-4')}>{line}</span>
						))}
					</TooltipContent>
				</Tooltip>
			</li>
		);
	};

	const tasksHeader = (
		<SidebarMenuButton
			type="button"
			size="lg"
			className="h-9 py-1.5 pl-2.5 pr-16 text-sm group-data-[collapsible=icon]:justify-center"
			aria-label={t('navigationBar.backgroundTasks', 'Background tasks')}
			aria-expanded={!collapsed.includes('tasks')}
			onClick={() => setCollapsed((current) => (current.includes('tasks') ? current.filter((item) => item !== 'tasks') : [...current, 'tasks']))}
			onKeyDown={(event: React.KeyboardEvent) => {
				if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
					event.preventDefault();
					event.currentTarget.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
				}
			}}
			onContextMenu={(event) => {
				event.preventDefault();
				void window.tasks
					.status()
					.catch(() => tasks)
					.then((current) => {
						const running = current.filter((task) => task.running);
						return choose([
							{ label: t('settings.cron.form.newTitle'), run: () => setNewTask(true) },
							'separator',
							{
								label: t('settings.cron.stopAll', 'Stop all running tasks'),
								enabled: running.length > 0,
								run: () => void Promise.all(running.map((task) => window.tasks.stop(task.id))).catch(() => undefined),
							},
						]);
					})
					.catch(() => undefined);
			}}
		>
			<Avatar className="size-5.5 shrink-0 rounded-full">
				<AvatarFallback className="rounded-full bg-transparent">
					<ListChecks className="size-4.5" />
				</AvatarFallback>
			</Avatar>
			<span className="truncate group-data-[collapsible=icon]:hidden">{t('navigationBar.backgroundTasks', 'Background tasks')}</span>
			<ChevronRight
				className={cn('pointer-events-none absolute top-2.5 right-2.5 size-4.5 text-muted-foreground transition-transform group-data-[collapsible=icon]:hidden', !collapsed.includes('tasks') && 'rotate-90')}
			/>
		</SidebarMenuButton>
	);

	return (
		<div data-slot="home-sidebar" className="flex h-full min-h-0 flex-col">
			{dialog}
			<header className="flex shrink-0 flex-col px-2 pb-2">
				<SidebarMenu className="gap-1">
					<Spaces />
					<SidebarMenuItem>
						<SidebarMenuButton
							type="button"
							size="lg"
							tooltip={t('library.title')}
							className={cn('h-9 py-1.5 pl-2.5 text-sm group-data-[collapsible=icon]:justify-center', libraryOpen && SPLIT_ITEM_ACTIVE_CLASS)}
							aria-current={libraryOpen ? 'page' : undefined}
							onClick={() => {
								playSound('navigate');
								navigate('/library');
							}}
						>
							<Avatar className="size-5.5 shrink-0 rounded-full">
								<AvatarFallback className="rounded-full bg-transparent">
									<Library className="size-4.5" />
								</AvatarFallback>
							</Avatar>
							<span className="truncate group-data-[collapsible=icon]:hidden">{t('library.title')}</span>
						</SidebarMenuButton>
					</SidebarMenuItem>
					<SidebarMenuItem className="relative group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-1">
						<SidebarMenuButton
							type="button"
							size="lg"
							tooltip={t('navigationBar.newChat', 'New Chat')}
							className="h-9 py-1.5 pl-2.5 pr-10 text-sm group-data-[collapsible=icon]:justify-center"
							aria-label={t('navigationBar.newChat', 'New chat')}
							onClick={() => startChat()}
						>
							<Avatar className="size-5.5 shrink-0 rounded-full">
								<AvatarFallback className="rounded-full bg-sidebar-accent text-sidebar-accent-foreground">
									<Plus className="size-4.5" />
								</AvatarFallback>
							</Avatar>
							<span className="truncate group-data-[collapsible=icon]:hidden">{t('navigationBar.newChat', 'New Chat')}</span>
						</SidebarMenuButton>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							className="absolute inset-y-0 right-1 my-auto text-muted-foreground group-data-[collapsible=icon]:static group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent"
							aria-label={t('settings.workspace.title', 'Workspace')}
							onClick={() => {
								playSound('navigate');
								navigate('/workspace');
							}}
						>
							<Briefcase className="size-4.5" />
						</Button>
					</SidebarMenuItem>
					{openExtension && (
						<SidebarMenuItem>
							<SidebarMenuButton
								type="button"
								tooltip={openExtension.title}
								className={cn('px-2.5 text-sm', SPLIT_ITEM_ACTIVE_CLASS)}
								aria-current="page"
							>
								{openExtension.icon ? (
									<img src={openExtension.icon} alt="" className="size-4.5 shrink-0 object-contain" />
								) : (
									<LayoutPanelLeft className="size-4.5 shrink-0" />
								)}
								<span className="truncate">{openExtension.title}</span>
							</SidebarMenuButton>
						</SidebarMenuItem>
					)}
				</SidebarMenu>
			</header>
			<section
				className="no-scrollbar min-h-0 flex-1 overflow-y-auto p-2 pt-3 group-data-[collapsible=icon]:invisible group-data-[collapsible=icon]:overflow-hidden"
				aria-busy={loading}
				onKeyDown={(event) => {
					if (event.key === 'Escape') clearSelection();
				}}
			>
				{pinnedSessions.length > 0 &&
					renderGroup(
						'pinned',
						t('settings.chatHistory.pinned', 'Pinned'),
						<nav aria-label={t('settings.chatHistory.pinned', 'Pinned')}>
							<Rows items={pinnedSessions} row={renderSession} />
						</nav>,
						{ sessions: pinnedSessions }
					)}
				{categories.map((category) => {
					const categorySessions = activeSessions.filter((session) => !session.pinned && assignments[session.id] === category.id);
					return renderGroup(
						category.id,
						category.name,
						<nav aria-label={category.name}>
							{categorySessions.length === 0 ? (
								<p className="px-2.5 py-1 text-xs text-muted-foreground">
									{t('settings.chatHistory.emptyCategory', 'Drag chats here')}
								</p>
							) : (
								<Rows items={categorySessions} row={renderSession} />
							)}
						</nav>,
						{ drop: category.id, sessions: categorySessions }
					);
				})}
				{renderGroup(
					'history',
					t('settings.chatHistory.history', 'Chat history'),
					<>
				{actionError ? (
					<p className="px-2.5 pb-2 text-xs text-destructive" role="alert">
						{actionError}
					</p>
				) : null}
				{loading ? (
					<div className="grid gap-2 px-2.5 py-1" aria-label={t('settings.chatHistory.loading')}>
						{[0, 1, 2, 3].map((row) => (
							<Skeleton key={row} className="h-8 w-full" />
						))}
					</div>
				) : error ? (
					<div className="grid gap-2 px-2.5 py-1 text-xs text-muted-foreground">
						<p>{t('settings.chatHistory.errors.load')}</p>
						<Button type="button" variant="ghost" size="sm" onClick={retrySessions}>
							{t('settings.chatHistory.refresh')}
						</Button>
					</div>
				) : activeSessions.length === 0 ? (
					<p className="px-2.5 py-1 text-xs text-muted-foreground">
						{t('settings.chatHistory.empty')}
					</p>
				) : (
					<nav aria-label={t('settings.chatHistory.title')}>
						<Rows items={recentSessions} row={renderSession} />
					</nav>
				)}
					</>,
					{ drop: null, sessions: recentSessions }
				)}
			</section>
			<div className="shrink-0 p-2">
				<SidebarMenu className="gap-1">
					<Collapsible open={!collapsed.includes('tasks')} render={<SidebarMenuItem className="relative" />}>
						{rail ? (
							<HoverCard>
								<HoverCardTrigger render={tasksHeader} />
								<HoverCardContent side="right" align="end" className="w-64 p-1">
									<div className="flex items-center justify-between py-0.5 pr-0.5 pl-2.5">
										<span className="text-xs font-medium text-muted-foreground">{t('navigationBar.backgroundTasks', 'Background tasks')}</span>
										<Button type="button" variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label={t('settings.cron.form.newTitle')} onClick={() => setNewTask(true)}>
											<Plus className="size-4.5" />
										</Button>
									</div>
									{tasks.length > 0 && <Rows items={tasks} row={taskRow} />}
								</HoverCardContent>
							</HoverCard>
						) : (
							tasksHeader
						)}
						{!collapsed.includes('tasks') && (
							<Tooltip>
								<TooltipTrigger
									render={
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											className="absolute top-1 right-7 text-muted-foreground group-data-[collapsible=icon]:hidden hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent"
											aria-label={t('settings.cron.form.newTitle')}
											onClick={() => setNewTask(true)}
										>
											<Plus className="size-4.5" />
										</Button>
									}
								/>
								<TooltipContent>{t('settings.cron.form.newTitle')}</TooltipContent>
							</Tooltip>
						)}
						{tasks.length > 0 && (
							<CollapsibleContent className="group-data-[collapsible=icon]:hidden">
								<nav aria-label={t('navigationBar.backgroundTasks', 'Background tasks')} className="pt-1">
									<Rows items={tasks} row={taskRow} />
								</nav>
							</CollapsibleContent>
						)}
					</Collapsible>
					{/* ponytail: no hover card on the folded sidebar, as the list's one element shows in one place. */}
					<Collapsible open={!collapsed.includes('terminals')} render={<SidebarMenuItem className="relative" />}>
						<SidebarMenuButton
							type="button"
							size="lg"
							tooltip={t('terminal.sessions', 'Terminal sessions')}
							className="h-9 py-1.5 pl-2.5 pr-16 text-sm group-data-[collapsible=icon]:justify-center"
							aria-label={t('terminal.sessions', 'Terminal sessions')}
							aria-expanded={!collapsed.includes('terminals')}
							onClick={() =>
								setCollapsed((current) => (current.includes('terminals') ? current.filter((item) => item !== 'terminals') : [...current, 'terminals']))
							}
					onKeyDown={(event: React.KeyboardEvent) => {
						if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
							event.preventDefault();
							event.currentTarget.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
						}
					}}
							onContextMenu={(event) => {
								event.preventDefault();
								shells.menu();
							}}
						>
							<Avatar className="size-5.5 shrink-0 rounded-full">
								<AvatarFallback className="rounded-full bg-transparent">
									<SquareTerminal className="size-4.5" />
								</AvatarFallback>
							</Avatar>
							<span className="truncate group-data-[collapsible=icon]:hidden">{t('terminal.sessions', 'Terminal sessions')}</span>
							<ChevronRight
								className={cn('pointer-events-none absolute top-2.5 right-2.5 size-4.5 text-muted-foreground transition-transform group-data-[collapsible=icon]:hidden', !collapsed.includes('terminals') && 'rotate-90')}
							/>
						</SidebarMenuButton>
						{!collapsed.includes('terminals') && (
							<Tooltip>
								<TooltipTrigger
									render={
										<Button
											type="button"
											variant="ghost"
											size="icon-sm"
											className="absolute top-1 right-7 text-muted-foreground group-data-[collapsible=icon]:hidden hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:hover:bg-sidebar-accent"
											aria-label={t('terminal.new', 'New Terminal')}
											onClick={shells.add}
										>
											<Plus className="size-4.5" />
										</Button>
									}
								/>
								<TooltipContent>{t('terminal.new', 'New Terminal')}</TooltipContent>
							</Tooltip>
						)}
						<CollapsibleContent className="group-data-[collapsible=icon]:hidden">
							<nav aria-label={t('terminal.sessions', 'Terminal sessions')} className="has-[li]:pt-1" ref={holdTerminals} />
						</CollapsibleContent>
					</Collapsible>
				</SidebarMenu>
				<Bots board={(
				<SidebarMenu className="gap-1">
					<SidebarMenuItem>
						<SidebarMenuButton
							type="button"
							size="lg"
							tooltip={t('settings.board.navigation', 'White board')}
							className="h-9 py-1.5 pl-2.5 text-sm group-data-[collapsible=icon]:justify-center"
							aria-haspopup="dialog"
							onClick={() => {
								playSound('navigate');
								setBoard(true);
							}}
						>
							<Avatar className="size-5.5 shrink-0 rounded-full">
								<AvatarFallback className="rounded-full bg-transparent">
									<BoardStickyNote className="size-4.5" />
								</AvatarFallback>
							</Avatar>
							<span className="truncate group-data-[collapsible=icon]:hidden">{t('settings.board.navigation', 'White board')}</span>
						</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
				)} />
			</div>
			<BoardModal open={board} onOpenChange={setBoard} />
			{newTask && (
				<Suspense fallback={null}>
					<TaskForm
						onClose={(id) => {
							setNewTask(false);
							if (id) navigate(`/tasks/${id}`);
						}}
					/>
				</Suspense>
			)}
			<Dialog open={!!pendingAction} onOpenChange={(open) => { if (!open) setPendingAction(undefined); }}>
				<DialogContent showCloseButton={false}>
					<DialogHeader>
						<DialogTitle>{t('settings.chatHistory.compact')}</DialogTitle>
						<DialogDescription>
							{pendingAction && t('settings.chatHistory.confirmCompact', { title: pendingAction.title })}
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<DialogClose render={<Button variant="outline">{t('common.cancel')}</Button>} />
						<Button onClick={confirmAction}>
							{t('settings.chatHistory.compact')}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<div role="status" className="group-data-[collapsible=icon]:hidden">
				{undo && (
					<div className="mx-2 mb-2 flex items-center gap-2 rounded-md bg-sidebar-accent py-1 pr-1 pl-2.5 text-xs text-sidebar-accent-foreground">
						<span className="min-w-0 flex-1 truncate">
							{t(undo.action === 'delete' ? 'settings.chatHistory.deleted' : 'settings.chatHistory.archivedCount', { count: undo.ids.length })}
						</span>
						<Button type="button" variant="ghost" size="xs" onClick={undoAction}>
							{t('common.undo')}
						</Button>
					</div>
				)}
			</div>
			<AppSidebarFooter />
		</div>
	);
}
