import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { closeApp } from './close';
import { launchApp, launchMain } from './helpers';

let app: ElectronApplication;
let page: Page;
let userDataDir: string;
let models: Server;

test.beforeAll(async () => {
	models = createServer((_request, response) => {
		response.setHeader('content-type', 'application/json');
		response.end(JSON.stringify({ data: [{ id: 'test-model' }, { id: 'other-model' }] }));
	});
	await new Promise<void>((resolve) => models.listen(0, '127.0.0.1', resolve));
	({ app, page, userDataDir } = await launchMain({
		baseUrl: `http://127.0.0.1:${(models.address() as AddressInfo).port}/v1`,
	}));
	await page.evaluate(() => window.app.setUpdateChannel('off'));
	await page.reload();
	await expect(page).toHaveURL(/#\/?home$/);
	await expect(page.locator('#root')).not.toBeEmpty();
});

test.afterAll(async () => {
	models.close();
	await closeApp(app, userDataDir);
});

/**
 * Every navigable top-level route. The app uses a hash router, so we can drive
 * navigation deterministically regardless of onboarding/IPC state. A route that
 * fails to import or throws on mount is caught by the route ErrorBoundary, which
 * renders "This page crashed" — so its absence is the smoke signal.
 */
const routes = [
	'/home',
	'/workspace',
	'/settings',
	'/settings/general',
	'/library',
	'/settings/storage',
	'/settings/general/media/microphone',
	'/settings/plugins',
	'/settings/skills',
	'/settings/services',
	'/settings/mcp',
	'/settings/mcp/missing',
	'/settings/agent/rag',
	'/settings/tasks',
	'/settings/agent',
	'/settings/agent/chathistory',
	'/settings/agent/permissions',
	'/settings/account',
	'/settings/coding',
	'/settings/workspace',
	'/settings/shortcuts',
	'/settings/editor',
	'/settings/privacy',
	'/settings/usage',
	'/settings/board',
	'/settings/browser',
	'/settings/browser/passwords',
	'/settings/browser/addresses',
	'/settings/browser/bookmarks',
	'/settings/browser/history',
	'/settings/cloud',
	'/settings/models',
	'/settings/knowledge',
	'/settings/knowledge/skipped',
	'/settings/providers',
	'/settings/memory',
	'/settings/voice',
	'/settings/voice/history',
	'/settings/messaging',
	'/settings/channels',
	'/settings/tasks/new',
	'/settings/tasks/history',
	'/settings/tasks/inbox',
	'/settings/agent/tools',
	'/settings/agent/mcp-tools',
	'/settings/apps',
	'/settings/agent/compaction',
	'/tasks/missing',
	'/channels/missing',
];

for (const route of routes) {
	test(`route ${route} mounts without crashing`, async () => {
		await page.evaluate((hash) => {
			window.location.hash = `#${hash}`;
		}, route);
		// Let the lazy chunk load and the component mount.
		await page.waitForTimeout(500);
		await expect(page.locator('#root')).not.toBeEmpty();
		await expect(page.getByText('This page crashed')).toHaveCount(0);
		await expect(page.getByText('Page not found', { exact: true })).toHaveCount(0);
	});
}

test('the former Storage route redirects to Cloud', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/settings/storage';
	});
	await expect(page).toHaveURL(/#\/settings\/cloud$/);
});

test('New Chat and session selection focus the prompt', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/home';
	});
	const sessionId = '33333333-3333-4333-8333-333333333333';
	const sessionFolder = path.join(userDataDir, 'sessions', sessionId);
	mkdirSync(sessionFolder, { recursive: true });
	writeFileSync(path.join(sessionFolder, 'info.json'), JSON.stringify({ type: 'main' }));
	writeFileSync(path.join(sessionFolder, 'messages.json'), '[]\n');

	const sidebar = page.locator('[data-slot="home-sidebar"]');
	const prompt = page.getByRole('textbox', { name: 'Message your assistant' });
	const savedChat = sidebar.getByRole('button', { name: 'Untitled chat', exact: true });
	await expect(savedChat).toBeVisible();
	await sidebar.getByRole('button', { name: 'New Chat' }).click();
	await expect(prompt).toBeFocused();
	await savedChat.click();
	await expect(prompt).toBeFocused();
	await sidebar.getByRole('button', { name: 'New Chat' }).click();
	await expect(prompt).toBeFocused();
	await savedChat.click();
	await expect(prompt).toBeFocused();
});

test('Settings keeps Plugins and Apps in the main list without a footer', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/settings/plugins';
	});
	const sidebar = page.locator('[data-slot="settings-sidebar"]');
	const list = sidebar.locator('.overflow-y-auto');
	const plugins = list.getByRole('link', { name: 'Plugins', exact: true });
	const extensionsGroup = plugins.locator('xpath=ancestor::section[@data-slot="split-pane-group"]');

	await expect(sidebar.locator('[data-slot="sidebar-footer"]')).toHaveCount(0);
	await expect(plugins).toHaveAttribute('aria-current', 'page');
	await expect(extensionsGroup.getByRole('link', { name: 'Apps', exact: true })).toHaveCount(1);
	await extensionsGroup.getByRole('link', { name: 'Apps', exact: true }).click();
	await expect(page).toHaveURL(/#\/settings\/apps$/);
});

test('navigation bar gaps stay draggable while buttons remain clickable', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/home';
	});
	const navigationBar = page.locator('[data-slot="navigationbar"]');
	const leftGroup = navigationBar.locator(':scope > div').first();

	await expect(navigationBar).toHaveCSS('-webkit-app-region', 'drag');
	await expect(leftGroup).not.toHaveCSS('-webkit-app-region', 'no-drag');
	await expect(navigationBar.getByRole('button').first()).toHaveCSS(
		'-webkit-app-region',
		'no-drag'
	);
});

test('the navbar opens Search and Workspace keeps its sidebar footer', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/home';
	});
	await page.evaluate(async () => {
		await window.agent.createWorkspaceDirectory('', 'Notes');
		await window.agent.createWorkspaceFile('Notes', 'plan.md');
		await window.agent.writeWorkspaceFile('Notes/plan.md', '# Plan');
		await window.agent.createWorkspaceFile('Notes', 'config.json');
		await window.agent.writeWorkspaceFile('Notes/config.json', '{"enabled": true}');
	});
	const sidebar = page.locator('[data-slot="home-sidebar"]');
	const actions = sidebar.locator('header [data-sidebar="menu-button"]');
	await expect(actions).toHaveCount(4);
	await expect(actions.nth(0)).toHaveAccessibleName('Switch workspace');
	await expect(actions.nth(1)).toContainText('Library');
	await expect(actions.nth(2)).toContainText('Background tasks');
	await expect(actions.nth(3)).toContainText('New Chat');
	await expect(actions.nth(3).locator('kbd')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Open Coder' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Open Workspace' })).toHaveCount(0);
	await expect(page.getByRole('group', { name: 'View' })).toHaveCount(0);
	const navigationBar = page.locator('[data-slot="navigationbar"]');
	const titleBar = page.locator('[data-slot="sidebar-header"]');
	const toggleButton = titleBar.getByRole('button', { name: 'Toggle Sidebar' });
	const searchButton = titleBar.getByRole('button', { name: 'Search' });
	await expect(navigationBar.getByRole('button', { name: 'Workspace' })).toHaveCount(0);
	await expect(navigationBar.getByRole('button', { name: 'Settings', exact: true })).toHaveCount(0);
	await expect(navigationBar.getByRole('button', { name: 'Start Voice' })).toHaveCount(
		0
	);
	await expect(toggleButton).toBeVisible();
	const isMac = await page.evaluate(
		() => navigator.platform === 'MacIntel' || navigator.platform.startsWith('Mac')
	);
	if (isMac) {
		const toggleBox = await toggleButton.boundingBox();
		expect(toggleBox).not.toBeNull();
		expect(toggleBox?.x).toBe(80);
	}
	await expect(searchButton.locator('.kucedr-icon-search')).toBeVisible();
	await searchButton.click();
	await expect(page.getByPlaceholder('Search routes and settings...')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.evaluate(() => {
		window.location.hash = '#/workspace';
	});
	await expect(page).toHaveURL(/#\/workspace$/);
	const workspaceSidebar = page.locator('[data-slot="workspace-sidebar"]');
	const sidebarFooter = workspaceSidebar.locator('[data-slot="sidebar-footer"]');
	const accountMenuButton = sidebarFooter.getByRole('button', { name: /account menu/i });
	const footerSettingsButton = sidebarFooter.getByRole('button', { name: 'Settings', exact: true });
	await expect(sidebarFooter).toBeVisible();
	await expect(footerSettingsButton).toBeVisible();
	await expect(sidebarFooter.locator('.kucedr-icon-ellipsis-vertical')).toHaveCount(0);
	await accountMenuButton.hover();
	await page.waitForTimeout(200);
	const itemHoverColor = await accountMenuButton.evaluate(
		(element) => getComputedStyle(element).backgroundColor
	);
	await footerSettingsButton.hover();
	await page.waitForTimeout(200);
	const settingsHoverColor = await footerSettingsButton.evaluate(
		(element) => getComputedStyle(element).backgroundColor
	);
	expect(settingsHoverColor).toBe(itemHoverColor);
	await accountMenuButton.click();
	await expect(page.getByRole('menu')).toBeVisible();
	await page.keyboard.press('Escape');
	const workspace = page.getByRole('navigation', { name: 'Workspace files' });
	await expect(workspace.getByText('Notes')).toBeVisible();
	await workspace.getByText('Notes').click();
	await workspace.getByRole('button', { name: 'plan.md' }).click();
	await expect(page.getByRole('heading', { name: 'Plan' })).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Markdown preview editor' })).toHaveAttribute(
		'contenteditable',
		'true'
	);
	await page.getByRole('heading', { name: 'Plan' }).click();
	await page.keyboard.press('End');
	await page.keyboard.type(' draft');
	await expect(page.getByRole('heading', { name: 'Plan draft' })).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Note content' })).toHaveCount(0);
	const markdownModes = page.getByRole('group', { name: 'Markdown view' });
	await expect
		.poll(() =>
			markdownModes.getByRole('button', { name: 'Text' }).evaluate((button) => {
				const fill = button.firstElementChild;
				return (
					fill !== null &&
					getComputedStyle(button).borderTopColor === getComputedStyle(fill).backgroundColor
				);
			})
		)
		.toBe(true);
	await expect(markdownModes.getByRole('button', { name: 'Raw' })).not.toHaveCSS(
		'border-top-left-radius',
		'0px'
	);
	await expect(markdownModes.getByRole('button', { name: 'Raw' })).toHaveCSS(
		'border-top-right-radius',
		'0px'
	);
	await expect(markdownModes.getByRole('button', { name: 'Raw' })).toHaveCSS(
		'border-bottom-right-radius',
		'0px'
	);
	await expect(markdownModes.getByRole('button', { name: 'Text' })).toHaveCSS(
		'border-top-left-radius',
		'0px'
	);
	await expect(markdownModes.getByRole('button', { name: 'Text' })).toHaveCSS(
		'border-bottom-left-radius',
		'0px'
	);
	await expect(markdownModes.getByRole('button', { name: 'Text' })).not.toHaveCSS(
		'border-top-right-radius',
		'0px'
	);
	await markdownModes.getByRole('button', { name: 'Raw' }).click();
	await expect(markdownModes.getByRole('button', { name: 'Raw' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect
		.poll(() =>
			markdownModes.getByRole('button', { name: 'Raw' }).evaluate((button) => {
				const fill = button.firstElementChild;
				return (
					fill !== null &&
					getComputedStyle(button).borderTopColor === getComputedStyle(fill).backgroundColor
				);
			})
		)
		.toBe(true);
	await expect(page.getByRole('textbox', { name: 'Note content' })).toContainText('# Plan draft');
	await expect(page.getByRole('textbox', { name: 'Note content' })).toHaveCSS(
		'padding-left',
		'0px'
	);
	await expect(
		page.getByRole('textbox', { name: 'Note content' }).locator('xpath=ancestor::article')
	).toHaveCSS('padding-top', '96px');
	await page.getByRole('textbox', { name: 'Note content' }).fill('# Revised plan');
	await markdownModes.getByRole('button', { name: 'Text' }).click();
	await expect(markdownModes.getByRole('button', { name: 'Text' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByRole('heading', { name: 'Revised plan' })).toBeVisible();
	await markdownModes.getByRole('button', { name: 'Raw' }).click();
	await page.getByRole('textbox', { name: 'Note content' }).fill('# Saved plan');
	await expect(workspace.getByRole('button', { name: 'plan.md' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	const rootFolderButton = page.getByRole('button', { name: 'Browse workspace root' });
	await expect(rootFolderButton).toHaveCSS('margin-right', '0px');
	const folderBackground = await rootFolderButton.evaluate(
		(button) => getComputedStyle(button).backgroundColor
	);
	await rootFolderButton.hover();
	await expect(rootFolderButton).toHaveCSS('background-color', folderBackground);
	await rootFolderButton.click();
	const breadcrumbTree = page.getByRole('tree', { name: 'Workspace files' });
	const notesFolder = breadcrumbTree.getByRole('treeitem', { name: 'Notes' });
	// The tree opens with the selected file's ancestors already expanded.
	await expect(notesFolder).toHaveAttribute('aria-expanded', 'true');
	// Wait for the children to render and focus to land, or ArrowDown races them.
	await expect(breadcrumbTree.getByRole('treeitem', { name: 'config.json' })).toBeVisible();
	await expect(breadcrumbTree.getByRole('treeitem', { name: 'plan.md' })).toBeFocused();
	await notesFolder.focus();
	await expect(notesFolder).toBeFocused();
	await notesFolder.press('ArrowDown');
	await expect(breadcrumbTree.getByRole('treeitem', { name: 'config.json' })).toBeFocused();
	await breadcrumbTree.getByRole('treeitem', { name: 'config.json' }).click();
	await expect(breadcrumbTree).toHaveCount(0);
	await expect(page.getByRole('textbox', { name: 'Code editor' })).toContainText('"enabled": true');
	await expect(workspace.getByRole('button', { name: 'config.json' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect
		.poll(() => page.evaluate(() => window.agent.readWorkspaceFile('Notes/plan.md')))
		.toBe('# Saved plan');
	await expect(page.getByRole('textbox', { name: 'Code editor' })).toContainText('"enabled": true');
	await page.evaluate(async () => {
		await window.agent.createWorkspaceFile('Notes', 'updated.md');
	});
	await expect(workspace.getByText('updated.md')).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Message your assistant' })).toHaveCount(0);
	await page
		.locator('[data-slot="workspace-sidebar"]')
		.getByRole('button', { name: 'Back to home' })
		.click();
	await expect(page).toHaveURL(/#\/home$/);
});

test('Workspace file routes support back and forward', async () => {
	await page.evaluate(async () => {
		localStorage.removeItem('workspace-selected-file');
		await window.agent.createWorkspaceDirectory('', 'History');
		await window.agent.createWorkspaceFile('History', 'first.json');
		await window.agent.createWorkspaceFile('History', 'second.json');
		await window.agent.writeWorkspaceFile('History/first.json', '{"page": "first"}');
		await window.agent.writeWorkspaceFile('History/second.json', '{"page": "second"}');
		window.location.hash = '#/workspace';
	});
	const workspace = page.getByRole('navigation', { name: 'Workspace files' });
	await workspace.getByText('History', { exact: true }).click();
	await workspace.getByRole('button', { name: 'first.json' }).click();
	await expect(page).toHaveURL(/file=History%2Ffirst.json/);
	await workspace.getByRole('button', { name: 'second.json' }).click();
	await expect(page.getByRole('textbox', { name: 'Code editor' })).toContainText('second');
	await page.getByRole('button', { name: 'Go back' }).first().click();
	await expect(page).toHaveURL(/file=History%2Ffirst.json/);
	await expect(workspace.getByRole('button', { name: 'first.json' })).toHaveAttribute('aria-current', 'page');
	await expect(page.getByRole('textbox', { name: 'Code editor' })).toContainText('first');
	await page.getByRole('button', { name: 'Go forward' }).first().click();
	await expect(page).toHaveURL(/file=History%2Fsecond.json/);
	await expect(workspace.getByRole('button', { name: 'second.json' })).toHaveAttribute('aria-current', 'page');
	await expect(page.getByRole('textbox', { name: 'Code editor' })).toContainText('second');
	await page.reload();
	await expect(page.getByRole('textbox', { name: 'Code editor' })).toContainText('second');
});

test('Workspace breadcrumbs browse folders and sibling files', async ({ browserName: _browserName }, testInfo) => {
	const longName = `${'very-long-file-name-'.repeat(9)}.md`;
	await page.evaluate(async (name) => {
		await window.agent.createWorkspaceDirectory('', 'CrumbPicker');
		await window.agent.createWorkspaceDirectory('CrumbPicker', 'Nested');
		await window.agent.createWorkspaceDirectory('CrumbPicker/Nested', 'Sub');
		await window.agent.createWorkspaceFile('CrumbPicker', 'one.md');
		await window.agent.createWorkspaceFile('CrumbPicker/Nested', 'deep.md');
		await window.agent.createWorkspaceFile('CrumbPicker/Nested', 'next.md');
		await window.agent.createWorkspaceFile('CrumbPicker/Nested', name);
		window.location.hash = '#/workspace';
	}, longName);
	const workspace = page.getByRole('navigation', { name: 'Workspace files' });
	await workspace.getByText('CrumbPicker').click();
	await workspace.getByRole('button', { name: 'one.md' }).click();
	const navbar = page.locator('[data-slot="navigationbar"]');
	await expect(navbar.getByRole('navigation', { name: 'File path' })).toBeVisible();
	await expect(page.getByRole('banner', { name: 'File navigation' })).toHaveCount(0);
	const actions = page.locator('[data-slot="workspace-content"]');
	await expect(actions.getByRole('button', { name: 'Find in file', exact: true })).toBeVisible();
	await expect(actions.getByRole('button', { name: 'Full width', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Find in file', exact: true }).click();
	const findInput = page.getByRole('textbox', { name: 'Find in file', exact: true });
	await findInput.fill('one');
	await findInput.press('ArrowLeft');
	await expect(findInput).toBeFocused();
	await expect(findInput).toHaveValue('one');
	await expect(findInput).toHaveCSS('outline-width', '1px');
	await page.screenshot({ path: testInfo.outputPath('workspace-find.png') });
	await findInput.press('Escape');
	await page.getByRole('button', { name: 'Browse CrumbPicker' }).click();
	const folderTree = page.getByRole('tree', { name: 'Workspace files' });
	await expect(folderTree.getByRole('treeitem', { name: 'one.md' })).toBeVisible();
	await folderTree.getByRole('treeitem', { name: 'Nested' }).click();
	await expect(folderTree.getByRole('treeitem', { name: 'deep.md' })).toBeVisible();
	await folderTree.getByRole('treeitem', { name: 'deep.md' }).click();
	await expect(page.getByRole('button', { name: 'Browse deep.md' })).toBeVisible();
	await expect
		.poll(() => page.evaluate(() => localStorage.getItem('workspace-selected-file')))
		.toBe('CrumbPicker/Nested/deep.md');
	await page.getByRole('button', { name: 'Browse Nested' }).click();
	const nestedTree = page.getByRole('tree', { name: 'Workspace files' });
	await expect(nestedTree.getByRole('treeitem', { name: 'next.md' })).toBeVisible();
	await expect(nestedTree.getByRole('treeitem', { name: 'Sub' })).toBeVisible();
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Browse deep.md' }).click();
	const fileTree = page.getByRole('tree', { name: 'Workspace files' });
	await expect(fileTree.getByRole('treeitem')).toHaveCount(3);
	await expect(fileTree.getByRole('treeitem', { name: 'Sub' })).toHaveCount(0);
	await fileTree.getByRole('treeitem', { name: 'next.md' }).click();
	await expect(page.getByRole('button', { name: 'Browse next.md' })).toBeVisible();
	await expect
		.poll(() => page.evaluate(() => localStorage.getItem('workspace-selected-file')))
		.toBe('CrumbPicker/Nested/next.md');
	await page.getByRole('button', { name: 'Browse next.md' }).click();
	await page
		.getByRole('tree', { name: 'Workspace files' })
		.getByRole('treeitem', { name: longName })
		.click();
	const filenameButton = page.getByRole('button', { name: `Browse ${longName}` });
	await expect(filenameButton.locator('span')).toHaveCSS('text-overflow', 'ellipsis');
	await expect
		.poll(() => filenameButton.evaluate((button) => button.scrollWidth <= button.clientWidth))
		.toBe(true);
});

test('Workspace keeps its files and selection across chat navigation and refreshes changed content', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/home';
	});
	await page.evaluate(async () => {
		await window.agent.createWorkspaceDirectory('', 'Return');
		await window.agent.createWorkspaceFile('Return', 'state.json');
		await window.agent.writeWorkspaceFile('Return/state.json', '{"current": 1}');
	});
	await page.evaluate(() => {
		window.location.hash = '#/workspace';
	});
	const workspace = page.getByRole('navigation', { name: 'Workspace files' });
	await workspace.getByText('Return').click();
	await workspace.getByRole('button', { name: 'state.json' }).click();
	await expect(page.getByRole('textbox', { name: 'Code editor' })).toContainText('"current": 1');
	const fileInformation = page.locator('footer[aria-label="File information"]');
	await expect(fileInformation.locator('time')).toHaveAttribute('aria-label', /^Updated /);
	const footerBeforeRefresh = await fileInformation.textContent();
	await expect
		.poll(() => page.evaluate(() => localStorage.getItem('workspace-selected-file')))
		.toBe('Return/state.json');
	await page.reload();
	await expect(workspace.getByRole('button', { name: 'state.json' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(page.getByRole('textbox', { name: 'Code editor' })).toContainText('"current": 1');
	await expect(fileInformation).toHaveText(footerBeforeRefresh ?? '');
	await page
		.locator('[data-slot="workspace-sidebar"]')
		.getByRole('button', { name: 'Back to home' })
		.click();
	await page.getByRole('button', { name: 'Workspace', exact: true }).click();
	await expect(workspace.getByRole('button', { name: 'state.json' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(page.getByRole('textbox', { name: 'Code editor' })).toContainText('"current": 1');
	await expect(workspace.getByText('Loading files…')).toHaveCount(0);
	await page
		.locator('[data-slot="workspace-sidebar"]')
		.getByRole('button', { name: 'Back to home' })
		.click();
	await page.evaluate(() => window.agent.writeWorkspaceFile('Return/state.json', '{"current": 2}'));
	await page.getByRole('button', { name: 'Workspace', exact: true }).click();
	await expect(page.getByRole('textbox', { name: 'Code editor' })).toContainText('"current": 2');
});

test('Workspace releases its mounted UI before navigating from Home to Settings', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/workspace';
	});
	await expect(page.locator('[data-slot="workspace-sidebar"]')).toBeVisible();
	await page
		.locator('[data-slot="workspace-sidebar"]')
		.getByRole('button', { name: 'Back to home' })
		.click();
	await expect(page.locator('[data-slot="workspace-sidebar"]')).toHaveCount(0);
	await page.evaluate(() => {
		window.location.hash = '#/settings/general';
	});
	await expect(page.locator('[data-slot="settings-workspace"]')).toBeVisible();
	await expect(page.locator('[data-slot="workspace-content"]')).toHaveCount(0);
});

test('clicking above workspace text keeps the cursor at the start', async () => {
	await page.evaluate(async () => {
		await window.agent.createWorkspaceFile('', 'scroll-click-test.md');
		await window.agent.writeWorkspaceFile('scroll-click-test.md', Array.from({ length: 100 }, (_, index) => `Paragraph ${index}`).join('\n\n'));
		window.location.hash = '#/workspace';
	});
	await page.getByRole('navigation', { name: 'Workspace files' }).getByRole('button', { name: 'scroll-click-test.md' }).click();
	const content = page.locator('.workspace-markdown-content');
	const scroll = content.locator('..');
	await expect(content.locator('p').first()).toHaveText('Paragraph 0');
	await content.click({ position: { x: 20, y: 72 } });
	await expect(content.getByRole('textbox', { name: 'Markdown preview editor' })).toBeFocused();
	await expect.poll(() => scroll.evaluate((element) => element.scrollTop)).toBe(0);
	await page.keyboard.type('Start ');
	await expect(content.locator('p').first()).toHaveText('Start Paragraph 0');
});

test('the last words typed in a workspace file are saved when the window reloads', async () => {
	await page.evaluate(async () => {
		await window.agent.createWorkspaceFile('', 'reload-test.md');
		await window.agent.writeWorkspaceFile('reload-test.md', 'Before');
		window.location.hash = '#/workspace';
	});
	await page.getByRole('navigation', { name: 'Workspace files' }).getByRole('button', { name: 'reload-test.md' }).click();
	const editor = page.getByRole('textbox', { name: 'Markdown preview editor' });
	await expect(editor).toHaveText('Before');
	await editor.click();
	// The editor sets its selection once more 20 ms after it gets the focus, over any that came before.
	await page.waitForTimeout(100);
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
	await page.keyboard.type(' and after');
	await expect(editor).toHaveText('Before and after');
	await page.reload();
	expect((await page.evaluate(() => window.agent.readWorkspaceFile('reload-test.md')))?.trim()).toBe('Before and after');
});

test('Workspace editor options share the file container and control its styles', async () => {
	await page.evaluate(async () => {
		await window.agent.createWorkspaceFile('', 'details-test.md');
		await window.agent.writeWorkspaceFile('details-test.md', 'Workspace details test');
		window.location.hash = '#/workspace';
	});
	await page.getByRole('navigation', { name: 'Workspace files' }).getByRole('button', { name: 'details-test.md' }).click();
	const content = page.locator('[data-slot="workspace-content"]');
	const toolbarToggle = content.getByRole('button', { name: 'Toolbar', exact: true });
	await toolbarToggle.click();
	await expect(toolbarToggle).toHaveAttribute('aria-pressed', 'true');
	await content.getByRole('textbox', { name: 'Markdown preview editor' }).click();
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+f' : 'Control+f');
	const details = content.getByRole('search');
	await expect(details).toBeVisible();
	await expect(content.getByRole('toolbar', { name: 'Blocks', exact: true })).toBeVisible();

	await details.getByRole('textbox', { name: 'Find in file' }).fill('Workspace');
	await expect(details).toContainText('1 match');
	await details.getByRole('button', { name: 'Clear search' }).click();
	await expect(details.getByRole('combobox', { name: 'Sidebar text size' })).toHaveCount(0);
	await expect(details.getByRole('separator', { name: 'Resize editor options' })).toHaveCount(0);
	await expect(details.getByRole('heading', { name: 'View', exact: true })).toHaveCount(0);
	const editor = content.getByRole('textbox', { name: 'Markdown preview editor' });
	await editor.click();
	// The editor sets its selection once more 20 ms after it gets the focus, over any that came before.
	await page.waitForTimeout(100);
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
	await content.getByRole('toolbar', { name: 'Editor actions' }).getByRole('button', { name: 'Bold', exact: true }).click();
	await expect(editor.locator('strong')).toHaveText('Workspace details test');
	await expect(content.getByRole('textbox', { name: 'Markdown preview editor' })).toBeVisible();
	await expect(content.locator('footer[aria-label="File information"]')).toBeVisible();
	await content.getByRole('button', { name: 'Full width' }).click();
	await expect(content.getByRole('button', { name: 'Full width' })).toHaveAttribute('aria-pressed', 'true');
	await content.getByRole('button', { name: 'Full width' }).click();
	await toolbarToggle.click();
	await expect(toolbarToggle).toHaveAttribute('aria-pressed', 'false');
	await expect(content.getByRole('complementary', { name: 'Workspace search' })).toHaveCount(0);
	await page.evaluate(() => { window.location.hash = '#/home'; });
	await expect(page.getByRole('button', { name: 'Search sidebar', exact: true })).toHaveCount(0);
});

async function startNewParagraph(editor: Locator, text: string): Promise<void> {
	// The editor shows the file opened before until the new one is read.
	await expect(editor).toHaveText(text);
	const paragraph = editor.locator('p').first();
	await expect(paragraph).not.toBeEmpty();
	const { length } = (await paragraph.textContent())!;
	await paragraph.click();
	await expect(async () => {
		await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
		const offset = await page.evaluate(
			() => new Promise((resolve) => requestAnimationFrame(() => resolve(window.getSelection()?.anchorOffset)))
		);
		expect(offset).toBe(length);
	}).toPass();
	await page.keyboard.press('Enter');
}

test('Workspace slash AI opens a Home-style composer inline', async () => {
	await app.evaluate(({ ipcMain }) => {
		ipcMain.removeHandler('text:stream-text');
		ipcMain.handle('text:stream-text', async (event, id) => {
			for (const delta of ['Generated', ' ', '**bold', '**', '\n\n', 'Next paragraph']) {
				event.sender.send('text:delta', { id, delta });
				await new Promise((resolve) => setTimeout(resolve, 1000));
			}
			return { success: true };
		});
	});
	await page.evaluate(async () => {
		await window.app.setWorkspaceModel({ providerId: 'openai', modelId: 'test-model' });
		await window.agent.createWorkspaceFile('', 'inline-ai.md');
		await window.agent.writeWorkspaceFile('inline-ai.md', 'Original text');
		window.location.hash = '#/workspace';
	});
	await page.getByRole('navigation', { name: 'Workspace files' }).getByRole('button', { name: 'inline-ai.md' }).click();
	const editor = page.getByRole('textbox', { name: 'Markdown preview editor' });
	await startNewParagraph(editor, 'Original text');
	await page.keyboard.type('/ai');
	await page.getByRole('option', { name: 'Edit with AI', exact: true }).click();
	const composer = editor.locator('[data-slot="inline-ai-composer"]');
	await expect(composer).toBeVisible();
	await composer.getByRole('textbox', { name: 'AI instruction' }).fill('Write a paragraph');
	await composer.getByRole('button', { name: 'Send message', exact: true }).click();
	await expect(editor).toContainText('Generated');
	await expect(composer).toBeVisible();
	await expect.poll(() => editor.textContent()).toContain('Generated **bold');
	await expect(composer).toHaveCount(0);
	await expect(editor.locator('strong')).toHaveText('bold');
	await expect(editor).toContainText('Next paragraph');
	await expect(editor).toContainText('Original text');
});

test('Workspace AI uses and replaces selected text', async () => {
	await app.evaluate(({ ipcMain }) => {
		ipcMain.removeHandler('text:stream-text');
		ipcMain.handle('text:stream-text', async (event, id, request) => {
			if (!request.prompt.includes('Text:\nworld') || !request.prompt.includes('Make it friendly')) throw new Error('Selected text or instruction missing');
			event.sender.send('text:delta', { id, delta: 'friend' });
			await new Promise((resolve) => setTimeout(resolve, 500));
			event.sender.send('text:delta', { id, delta: 's' });
			return { success: true };
		});
	});
	await page.evaluate(async () => {
		await window.app.setWorkspaceModel({ providerId: 'openai', modelId: 'test-model' });
		await window.agent.createWorkspaceFile('', 'selection-ai.md');
		await window.agent.writeWorkspaceFile('selection-ai.md', 'Hello world today');
		window.location.hash = '#/workspace';
	});
	await page.getByRole('navigation', { name: 'Workspace files' }).getByRole('button', { name: 'selection-ai.md' }).click();
	const editor = page.getByRole('textbox', { name: 'Markdown preview editor' });
	await editor.click();
	// The editor sets its selection once more 20 ms after it gets the focus, over any that came before.
	await page.waitForTimeout(100);
	await page.keyboard.press('Home');
	for (let index = 0; index < 6; index++) await page.keyboard.press('ArrowRight');
	for (let index = 0; index < 5; index++) await page.keyboard.press('Shift+ArrowRight', { delay: 30 });
	await page.getByRole('toolbar', { name: 'Selection formatting' }).getByRole('button', { name: 'Edit with AI' }).click();
	const composer = editor.locator('[data-slot="inline-ai-composer"]');
	await expect(composer.getByRole('status')).toHaveText('Selected 7–12');
	await composer.getByRole('textbox', { name: 'AI instruction' }).fill('Make it friendly');
	await composer.getByRole('button', { name: 'Send message', exact: true }).click();
	await expect(editor).toContainText('Hello friend today');
	await expect(composer).toHaveCount(0);
	await expect(editor).toHaveText('Hello friends today');
});

test('Workspace AI captures text selected after opening the prompt', async () => {
	await app.evaluate(({ ipcMain }) => {
		ipcMain.removeHandler('text:stream-text');
		ipcMain.handle('text:stream-text', async (event, id, request) => {
			if (!request.prompt.includes('Text:\nworld')) throw new Error('Selected text missing');
			event.sender.send('text:delta', { id, delta: 'friends' });
			return { success: true };
		});
	});
	await page.evaluate(async () => {
		await window.app.setWorkspaceModel({ providerId: 'openai', modelId: 'test-model' });
		await window.agent.createWorkspaceFile('', 'selection-after-prompt.md');
		await window.agent.writeWorkspaceFile('selection-after-prompt.md', 'Hello world today');
		window.location.hash = '#/workspace';
	});
	await page.getByRole('navigation', { name: 'Workspace files' }).getByRole('button', { name: 'selection-after-prompt.md' }).click();
	const editor = page.getByRole('textbox', { name: 'Markdown preview editor' });
	await startNewParagraph(editor, 'Hello world today');
	await page.keyboard.type('/ai');
	await page.getByRole('option', { name: 'Edit with AI', exact: true }).click();
	const composer = editor.locator('[data-slot="inline-ai-composer"]');
	await expect(composer).toBeVisible();
	await editor.locator('p').first().click();
	// The editor sets its selection once more 20 ms after it gets the focus, over any that came before.
	await page.waitForTimeout(100);
	await editor.locator('p').first().evaluate((paragraph) => {
		const range = document.createRange();
		range.setStart(paragraph.firstChild!, 6);
		range.setEnd(paragraph.firstChild!, 11);
		const selection = window.getSelection()!;
		selection.removeAllRanges();
		selection.addRange(range);
		document.dispatchEvent(new Event('selectionchange'));
	});
		await expect(composer.getByRole('status')).toHaveText('Selected 7–12');
	await composer.getByRole('textbox', { name: 'AI instruction' }).fill('Make it friendly');
	await expect(composer.getByRole('status')).toHaveText('Selected 7–12');
	const highlight = editor.locator('.workspace-selection');
	await expect(highlight).toHaveText('world');
	await expect.poll(() => highlight.evaluate((element) => parseFloat(getComputedStyle(element).paddingTop))).toBeGreaterThan(0);
	await composer.getByRole('button', { name: 'Send message', exact: true }).click();
	await expect(composer).toHaveCount(0);
	await expect(editor).toHaveText('Hello friends today');
});

test('Workspace AI generates and inserts an image using its image model', async () => {
	const generated = { base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXkAAAAASUVORK5CYII=', path: path.join(userDataDir, 'generated-image.png') };
	writeFileSync(generated.path, Buffer.from(generated.base64, 'base64'));
	await app.evaluate(({ ipcMain }, generated) => {
		ipcMain.removeHandler('image:create-image');
		ipcMain.handle('image:create-image', async (_event, request) => {
			if (request.providerId !== 'openai' || request.modelId !== 'test-image' || request.prompt !== 'A blue bird\n\nSelected text:\nNotes') throw new Error('Wrong image request');
			return { success: true, data: { mimeType: 'image/png', ...generated } };
		});
	}, generated);
	await page.evaluate(async () => {
		await window.app.setWorkspaceImageModel({ providerId: 'openai', modelId: 'test-image' });
		await window.agent.createWorkspaceFile('', 'generated-image-test.md');
		await window.agent.writeWorkspaceFile('generated-image-test.md', 'Notes');
		window.location.hash = '#/workspace';
	});
	await page.getByRole('navigation', { name: 'Workspace files' }).getByRole('button', { name: 'generated-image-test.md' }).click();
	const editor = page.getByRole('textbox', { name: 'Markdown preview editor' });
	await startNewParagraph(editor, 'Notes');
	await page.keyboard.type('/ai');
	await page.getByRole('option', { name: 'Edit with AI', exact: true }).click();
	const composer = editor.locator('[data-slot="inline-ai-composer"]');
	const mode = composer.getByRole('button', { name: 'Generation type' });
	await expect(mode).toHaveText('Text');
	await mode.click();
	await expect(page.getByRole('menuitem', { name: 'Text', exact: true })).toBeVisible();
	await page.getByRole('menuitem', { name: 'Image', exact: true }).click();
	await expect(mode).toHaveText('Image');
	await expect(composer.getByRole('button', { name: 'Change image model' })).toBeVisible();
	await editor.locator('p').first().click();
	// The editor sets its selection once more 20 ms after it gets the focus, over any that came before.
	await page.waitForTimeout(100);
	await editor.locator('p').first().evaluate((paragraph) => {
		const range = document.createRange();
		range.selectNodeContents(paragraph);
		const selection = window.getSelection()!;
		selection.removeAllRanges();
		selection.addRange(range);
		document.dispatchEvent(new Event('selectionchange'));
	});
	await expect(composer.getByRole('status')).toContainText('Selected');
	await composer.getByRole('textbox', { name: 'AI instruction' }).fill('A blue bird');
	await composer.getByRole('button', { name: 'Send message' }).click();
	await expect(composer).toHaveCount(0);
	const image = editor.locator('img[alt="A blue bird"]');
	await expect(image).toBeVisible();
	await image.click();
	const preview = page.getByRole('dialog', { name: 'A blue bird' });
	await expect(preview.getByRole('img', { name: 'A blue bird' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(preview).toHaveCount(0);
	await expect(image).toHaveClass(/ProseMirror-selectednode/);
	await expect(page.getByRole('toolbar', { name: 'Selection formatting' })).toHaveCount(0);
	await expect(editor).toContainText('Notes');
	await expect.poll(() => page.evaluate(() => window.agent.readWorkspaceFile('generated-image-test.md'))).toContain('generated-image.png');
	const settings = JSON.parse(readFileSync(path.join(userDataDir, 'settings', 'editor.json'), 'utf8'));
	expect(settings.imageModel).toEqual({ providerId: 'openai', modelId: 'test-image' });
	await page.evaluate(() => { window.location.hash = '#/settings/editor'; });
	await expect(page.getByText('Image model', { exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Change image model' })).toBeVisible();
});

test('Workspace shows a slash hint in the focused empty paragraph', async () => {
	await page.evaluate(async () => {
		await window.agent.createWorkspaceFile('', 'paragraph-hint.md');
		await window.agent.writeWorkspaceFile('paragraph-hint.md', 'First paragraph');
		window.location.hash = '#/workspace';
	});
	await page.getByRole('navigation', { name: 'Workspace files' }).getByRole('button', { name: 'paragraph-hint.md' }).click();
	const editor = page.getByRole('textbox', { name: 'Markdown preview editor' });
	await expect(editor.locator('p').first()).toHaveText('First paragraph');
	await startNewParagraph(editor, 'First paragraph');
	const paragraph = editor.locator('p.is-empty');
	await expect(paragraph).toHaveAttribute('data-placeholder', 'Type / for options…');
	await expect.poll(() => paragraph.evaluate((element) => getComputedStyle(element, '::before').content)).toContain('Type / for options');
	await page.keyboard.type('Hello');
	await expect(editor.locator('p.is-empty')).toHaveCount(0);
});

test('editing Markdown Preview keeps table and task content', async () => {
	const markdown = '# Notes\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n- [x] Done';
	await page.evaluate(async (content) => {
		await window.agent.createWorkspaceFile('', 'formatted.md');
		await window.agent.writeWorkspaceFile('formatted.md', content);
		window.location.hash = '#/workspace';
	}, markdown);
	const workspace = page.getByRole('navigation', { name: 'Workspace files' });
	await workspace.getByRole('button', { name: 'formatted.md' }).click();
	await expect(page.getByRole('table')).toBeVisible();
	await expect(page.getByRole('checkbox')).toBeChecked();
	await page.getByRole('heading', { name: 'Notes' }).click();
	await page.keyboard.press('End');
	await page.keyboard.type(' updated');
	await page
		.getByRole('group', { name: 'Markdown view' })
		.getByRole('button', { name: 'Raw' })
		.click();
	await expect(page.getByRole('textbox', { name: 'Note content' })).toContainText('| A | B |');
	await expect(page.getByRole('textbox', { name: 'Note content' })).toContainText('- [x] Done');
	await expect(page.getByRole('textbox', { name: 'Note content' })).toContainText(
		'# Notes updated'
	);
	await expect
		.poll(() => page.evaluate(() => window.agent.readWorkspaceFile('formatted.md')))
		.toContain('# Notes updated');
	await expect
		.poll(() => page.evaluate(() => window.agent.readWorkspaceFile('formatted.md')))
		.toContain('- [x] Done');
});

test('Markdown editor offers selection formatting and searchable slash commands', async () => {
	await page.evaluate(async () => {
		await window.agent.createWorkspaceFile('', 'commands.md');
		await window.agent.writeWorkspaceFile('commands.md', 'Hello world');
		window.location.hash = '#/workspace';
	});
	await page.getByRole('navigation', { name: 'Workspace files' }).getByRole('button', { name: 'commands.md' }).click();
	const editor = page.getByRole('textbox', { name: 'Markdown preview editor' });
	await expect(editor).toHaveText('Hello world');
	await editor.click();
	// The editor sets its selection once more 20 ms after it gets the focus, over any that came before.
	await page.waitForTimeout(100);
	await page.keyboard.press('Home');
	await page.keyboard.press('Shift+ArrowRight');
	await page.keyboard.press('Shift+ArrowRight');
	await page.keyboard.press('Shift+ArrowRight');
	await page.keyboard.press('Shift+ArrowRight');
	await page.keyboard.press('Shift+ArrowRight');
	const formatting = page.getByRole('toolbar', { name: 'Selection formatting' });
	await formatting.getByRole('button', { name: 'Text style' }).click();
	await page.getByRole('menu', { name: 'Text styles' }).getByRole('menuitem', { name: 'Heading 1' }).click();
	await expect(editor.locator('h1')).toHaveText('Hello world');
	await formatting.getByRole('button', { name: 'Text style' }).click();
	await page.getByRole('menuitem', { name: 'Default text' }).click();
	await formatting.getByRole('button', { name: 'Bold' }).click();
	await expect(editor.locator('strong')).toHaveText('Hello');
	await formatting.getByRole('button', { name: 'Task list' }).click();
	await expect(editor.getByRole('checkbox')).toBeVisible();
	await formatting.getByRole('button', { name: 'Task list' }).click();
	await expect(editor.getByRole('checkbox')).toHaveCount(0);
	await page.keyboard.press('End');
	await page.keyboard.type(' /heading 2');
	await expect(page.getByRole('option', { name: 'Heading 2' })).toBeVisible();
	await page.keyboard.press('Enter');
	await expect(editor.locator('h2')).toContainText('Hello world');
	await expect(editor).not.toContainText('/heading');
	await expect(page.getByRole('toolbar', { name: 'Formatting', exact: true })).toHaveCount(0);
	await page.keyboard.press('Home');
	await page.keyboard.press('ArrowRight');
	await page.keyboard.type(' /quotex');
	await expect(page.getByRole('listbox', { name: 'Editor commands' })).toHaveCount(0);
	await page.keyboard.press('Backspace');
	await expect(page.getByRole('option', { name: 'Quote', exact: true })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('listbox', { name: 'Editor commands' })).toHaveCount(0);
	await expect(editor).toContainText('H /quoteello world');
});

test('Markdown comments stay in Source editing mode', async () => {
	await page.evaluate(async () => {
		await window.agent.createWorkspaceFile('', 'comments.md');
		await window.agent.writeWorkspaceFile('comments.md', '# Comments\n\n<!-- keep this -->');
		window.location.hash = '#/workspace';
	});
	await page
		.getByRole('navigation', { name: 'Workspace files' })
		.getByRole('button', { name: 'comments.md' })
		.click();
	await expect(
		page.getByText('The Text view would change or remove some formatting in this file, such as front matter, HTML or comments. Edit it in Raw.')
	).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Markdown preview editor' })).toHaveCount(0);
	await page
		.getByRole('group', { name: 'Markdown view' })
		.getByRole('button', { name: 'Raw' })
		.click();
	await expect(page.getByRole('textbox', { name: 'Note content' })).toContainText(
		'<!-- keep this -->'
	);
});

test('a new empty Markdown file opens in editable Preview', async () => {
	await page.evaluate(async () => {
		await window.agent.createWorkspaceFile('', 'empty-note.md');
		window.location.hash = '#/workspace';
	});
	await page
		.getByRole('navigation', { name: 'Workspace files' })
		.getByRole('button', { name: 'empty-note.md' })
		.click();
	await expect(page.getByRole('textbox', { name: 'Markdown preview editor' })).toBeVisible();
	await expect(page.getByText('This page crashed')).toHaveCount(0);
});

test('the settings home redirects to General', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/settings';
	});
	await expect(page).toHaveURL(/#\/settings\/general$/);
});

test('Command+, opens Settings', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/home';
	});
	await app.evaluate(({ BrowserWindow }) => {
		for (const type of ['keyDown', 'keyUp'] as const) {
			BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({
				type,
				keyCode: ',',
				modifiers: ['meta'],
			});
		}
	});
	await expect(page).toHaveURL(/#\/settings\/general$/);
});

test('the platform shortcut creates a new chat session', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/home';
	});
	await expect(page).toHaveURL(/#\/home$/);
	const previousSessionId = await page.evaluate(() => localStorage.getItem('chat-session-id'));

	await app.evaluate(({ BrowserWindow }) => {
		for (const type of ['keyDown', 'keyUp'] as const) {
			BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({
				type,
				keyCode: 'N',
				modifiers: [process.platform === 'darwin' ? 'meta' : 'control'],
			});
		}
	});

	await expect
		.poll(() => page.evaluate(() => localStorage.getItem('chat-session-id')))
		.not.toBe(previousSessionId);
	await expect(page.getByRole('textbox', { name: 'Message your assistant' })).toBeFocused();
});

test('the empty home state and composer use the intended spacing', async () => {
	await page.evaluate(() => {
		window.location.hash = '#/home';
	});
	await page.locator('[data-slot="home-sidebar"]').getByRole('button', { name: 'New Chat' }).click();

	const editor = page.getByRole('textbox', { name: 'Message your assistant' });
	const editorArea = editor.locator('xpath=..');
	const composer = editor.locator('xpath=ancestor::*[@data-expanded][1]');
	const field = composer.locator('[data-slot="input-group"]');
	const controls = page.locator('[data-slot="prompt-input-controls"]');
	const controlButtons = page.locator('[data-slot="prompt-input-control-buttons"]');
	const attachmentButton = page.getByRole('button', { name: 'Add attachment' });
	const sendButton = field.getByRole('button', { name: 'Send message' });
	const transcriptionButton = field.getByRole('button', { name: 'Dictate' });
	const modelButton = page.getByRole('button', { name: 'Change model' });

	await expect(field).toHaveCSS('min-height', '98px');
	await expect(editorArea).toHaveCSS('min-height', '24px');
	await expect(composer).toHaveCSS('border-radius', '24px');
	await expect(controls).toBeVisible();
	await expect(controlButtons).toHaveCSS('display', 'flex');
	await expect(controls.getByRole('status', { name: 'Kucedr is responding' })).toHaveCount(0);
	expect(await controls.evaluate((element) => element.parentElement?.dataset.slot)).toBe(
		'input-group-addon'
	);
	await expect(controls.getByRole('button', { name: 'Add attachment' })).toBeVisible();
	await expect(attachmentButton).toHaveCSS('width', '32px');
	await expect(attachmentButton).toHaveCSS('height', '32px');
	await expect(attachmentButton.locator('svg')).toHaveCSS('width', '16px');
	await expect(controls.getByText('Auto', { exact: true })).toHaveCount(0);
	await expect(modelButton).toContainText('test-model');
	await expect(modelButton.locator('.kucedr-icon-chevron-down')).toBeVisible();
	await expect(modelButton).toHaveCSS('height', '28px');
	await expect(modelButton).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
	await expect(composer).toHaveAttribute('data-expanded', 'false');
	await expect(sendButton).toBeDisabled();
	await expect(field.getByRole('button', { name: 'Start Voice' })).toHaveCount(0);
	await expect(transcriptionButton).toHaveCSS('width', '32px');
	await expect(transcriptionButton).toHaveCSS('height', '32px');
	const fieldBounds = await field.boundingBox();
	const transcriptionBounds = await transcriptionButton.boundingBox();
	const attachmentBounds = await attachmentButton.boundingBox();
	expect(fieldBounds && transcriptionBounds && attachmentBounds).toBeTruthy();
	expect(transcriptionBounds!.y).toBeGreaterThanOrEqual(fieldBounds!.y);
	expect(transcriptionBounds!.y).toBeGreaterThan(fieldBounds!.y + fieldBounds!.height / 2);
	expect(attachmentBounds!.y).toBeCloseTo(transcriptionBounds!.y, 0);
	expect((await modelButton.boundingBox())!.x).toBeGreaterThan(attachmentBounds!.x);
	await editor.pressSequentially('/create_t');
	await expect(page.getByRole('option', { name: /create_task/ })).toBeVisible();
	await editor.press('Enter');
	await expect(editor).toContainText('/create_task');
	await expect(editor).toBeFocused();
	await editor.fill('');
	await editor.pressSequentially('Hello');
	await expect(editor).toContainText('Hello');
	// The composer keeps its fixed height — typing must not resize or reflow it.
	await expect(composer).toHaveAttribute('data-expanded', 'false');
	await expect(sendButton).toBeVisible();
	await expect(sendButton).toBeEnabled();
	const sendBounds = await sendButton.boundingBox();
	const filledTranscriptionBounds = await transcriptionButton.boundingBox();
	expect(sendBounds && filledTranscriptionBounds).toBeTruthy();
	expect(sendBounds!.x).toBeGreaterThan(fieldBounds!.x);
	expect(sendBounds!.y).toBeGreaterThanOrEqual(fieldBounds!.y);
	expect(filledTranscriptionBounds!.x).toBeLessThan(sendBounds!.x);
	await expect(field).toHaveCSS('min-height', '98px');
	const filledFieldBounds = await field.boundingBox();
	const filledEditorBounds = await editor.boundingBox();
	expect(filledFieldBounds && filledEditorBounds).toBeTruthy();
	expect(filledEditorBounds!.y - filledFieldBounds!.y).toBeGreaterThanOrEqual(12);
	expect(filledEditorBounds!.y - filledFieldBounds!.y).toBeLessThan(20);
	await editor.fill('');
	await expect(composer).toHaveAttribute('data-expanded', 'false');
	await expect(sendButton).toBeDisabled();
	await expect(field).toHaveCSS('min-height', '98px');
	await modelButton.click();
	const modelMenu = page.getByRole('menu', { name: 'Change model' });
	const modelPopover = modelMenu.locator('xpath=..');
	await expect(modelMenu).toBeVisible();
	await expect(modelPopover).toHaveCSS('width', '384px');
	await expect(modelPopover.getByRole('textbox', { name: 'Search models' })).toBeVisible();
	await page.getByRole('menuitemradio', { name: /other-model/ }).click();
	await expect(modelButton).toContainText('other-model');
	await page.getByRole('menuitemradio', { name: /test-model/ }).click();
	await expect(modelButton).toContainText('test-model');
	await modelButton.click();
	await expect(modelMenu).toHaveCount(0);
});

test('empty Home shows the greeting above the composer', async () => {
	await page.evaluate(() => { window.location.hash = '#/home'; });
	const greeting = page.locator('[data-slot="home-workspace"] [data-slot="empty-title"]');
	await expect(greeting).toHaveText(/^Good (morning|afternoon|evening)$/);
	const greetingBounds = await greeting.boundingBox();
	const composerBounds = await page.locator('[data-slot="home-composer-shell"]').boundingBox();
	expect(greetingBounds && composerBounds).toBeTruthy();
	expect(greetingBounds!.y + greetingBounds!.height).toBeLessThanOrEqual(composerBounds!.y);
	await expect(
		page
			.locator('[data-slot="home-composer-shell"] > div')
			.filter({ has: page.locator('[data-slot="home-composer-container"]') })
	).toHaveCSS('max-width', '896px');
	const editor = page.getByRole('textbox', { name: 'Message your assistant' });
	await expect(editor.locator('[data-placeholder]')).toHaveAttribute('data-placeholder', 'Ask anything');
	await expect(page.getByLabel('Prompt suggestions')).toHaveCount(0);
});

test('Agent resources have icons and open their nested settings pages', async ({
	browserName: _browserName,
}, testInfo) => {
	await app.evaluate(({ BrowserWindow }) => {
		BrowserWindow.getAllWindows()[0].setSize(1100, 850);
	});
	const resources = [
		{ name: /^Tools/, path: 'tools', icon: 'wrench', current: 'Chat' },
		{ name: /^MCP tools/, path: 'mcp-tools', icon: 'network', current: 'Chat' },
	];
	for (const resource of resources) {
		await page.evaluate(() => {
			window.location.hash = '#/settings/agent';
		});
		const name = resource.name;
		const sidebarLink = page.locator('[data-slot="settings-sidebar"]').getByRole('link', { name });
		await expect(sidebarLink).toHaveCount(resource.current === 'Chat' ? 0 : 1);
		const pageLink = page.locator('[data-slot="settings-workspace"]').getByRole('link', { name });
		await expect(pageLink.locator(`svg.kucedr-icon-${resource.icon}`)).toBeVisible();
		await pageLink.click();
		await expect(page).toHaveURL(new RegExp(`#/settings/agent/${resource.path}$`));
		await expect(
			page
				.locator('[data-slot="settings-sidebar"]')
				.getByRole('link', { name: resource.current, exact: true })
		).toHaveAttribute('aria-current', 'page');
		await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
		await page
			.locator('[data-slot="settings-sidebar"]')
			.getByRole('link', { name: 'Chat', exact: true })
			.click();
	}
	await expect(page.getByRole('heading', { name: 'Chat', exact: true, level: 1 })).toBeVisible();
	const mcpTools = page
		.locator('[data-slot="settings-workspace"]')
		.getByRole('link', { name: /^MCP tools/ });
	await mcpTools.scrollIntoViewIfNeeded();
	await page.screenshot({ path: testInfo.outputPath('agent-desktop.png'), fullPage: true });
	await app.evaluate(({ BrowserWindow }) => {
		const window = BrowserWindow.getAllWindows()[0];
		window.setMinimumSize(390, 600);
		window.setSize(390, 800);
	});
	await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(390);
	await mcpTools.scrollIntoViewIfNeeded();
	await page.screenshot({ path: testInfo.outputPath('agent-narrow.png'), fullPage: true });
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
		true
	);
});

test('the start route redirects configured users to home', async () => {
	const first = await launchMain();
	await first.app.close();
	const relaunched = await launchApp([], first.userDataDir);
	try {
		expect(relaunched.page.url()).toMatch(/#\/?start$/);
		const home =
			relaunched.app.windows().find((window) => window !== relaunched.page) ??
			(await relaunched.app.waitForEvent('window'));
		await expect(home).toHaveURL(/#\/?home$/);
		await expect(home.locator('[data-slot="split-pane"]')).toBeAttached();
		await expect.poll(() => relaunched.page.isClosed()).toBe(true);
	} finally {
		await closeApp(relaunched.app, first.userDataDir);
	}
});
