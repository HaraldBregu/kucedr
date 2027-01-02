import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SidebarMenu } from '../../../src/renderer/src/components/ui/sidebar';
import { Spaces } from '../../../src/renderer/src/pages/home/Spaces';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';
import { flush } from './flush';

const workspaces = { pick: jest.fn(), create: jest.fn(), openWindow: jest.fn(), rename: jest.fn(), locate: jest.fn(), pickImage: jest.fn(), removeImage: jest.fn() };
const select = jest.fn();
const shop = { id: 'shop', name: 'Shop', folder: '/work/shop' };

const open = async (current: string, more: object = {}): Promise<HTMLElement> => {
	const list = [{ id: 'default', name: '' }, { ...shop, ...more }] as never;
	render(
		<SpacesContext.Provider value={{ current, workspaces: list, select }}>
			<SidebarMenu>
				<Spaces />
			</SidebarMenu>
		</SpacesContext.Provider>
	);
	await userEvent.click(screen.getByRole('button', { name: 'spaces.switch' }));
	return screen.findByRole('menu');
};
const edit = async (more?: object): Promise<HTMLElement> => {
	await userEvent.click(within(await open('shop', more)).getByRole('menuitem', { name: 'spaces.edit' }));
	return screen.findByRole('dialog');
};

beforeEach(() => {
	for (const mock of [...Object.values(workspaces), select]) mock.mockReset().mockResolvedValue(undefined);
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	Object.defineProperty(window, 'workspaces', { configurable: true, value: workspaces });
	Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) });
});

describe('the workspace menu', () => {
	it('switches to another workspace and tells why it could not', async () => {
		select.mockRejectedValue(new Error('The folder is gone.'));
		await userEvent.click(within(await open('default')).getByRole('menuitem', { name: /Shop/ }));
		expect(select.mock.calls).toEqual([['shop']]);
		expect(await screen.findByRole('alert')).toHaveTextContent('The folder is gone.');
	});

	it('does not switch to the one that is open, and edits all but the first one', async () => {
		const menu = await open('default');
		expect(within(menu).queryByRole('menuitem', { name: 'spaces.edit' })).not.toBeInTheDocument();
		await userEvent.click(within(menu).getByRole('menuitem', { name: /spaces.personal/ }));
		expect(select).not.toHaveBeenCalled();
	});

	it('makes one only of a folder that was picked', async () => {
		workspaces.pick.mockResolvedValueOnce(null).mockResolvedValueOnce('/work/new');
		await userEvent.click(within(await open('default')).getByRole('menuitem', { name: 'spaces.create' }));
		await flush();
		expect(workspaces.pick).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole('button', { name: 'spaces.switch' }));
		await userEvent.click(await screen.findByRole('menuitem', { name: 'spaces.create' }));
		const dialog = await screen.findByRole('dialog');
		expect(dialog).toHaveTextContent('/work/new');
		expect(select).not.toHaveBeenCalled();
		workspaces.create.mockResolvedValue({ id: 'new', name: 'new', folder: '/work/new' });
		await userEvent.click(within(dialog).getByRole('button', { name: 'spaces.createConfirm' }));
		await waitFor(() => expect(select.mock.calls).toEqual([['new']]));
	});

	it('opens the picked workspace in a window of its own and stays in this one', async () => {
		await userEvent.hover(within(await open('default')).getByRole('menuitem', { name: 'spaces.openWindow' }));
		await userEvent.keyboard('{ArrowRight}');
		await waitFor(() => expect(screen.getAllByRole('menu')).toHaveLength(2));
		await userEvent.click(within(screen.getAllByRole('menu')[1]).getByRole('menuitem', { name: /Shop/ }));
		expect(workspaces.openWindow.mock.calls).toEqual([['shop']]);
		expect(select).not.toHaveBeenCalled();
	});

	it('renames a workspace, and stays open with the reason when that fails', async () => {
		workspaces.rename.mockRejectedValueOnce(new Error('This name is taken.'));
		const dialog = await edit();
		const name = within(dialog).getByRole('textbox', { name: 'spaces.name' });
		const save = within(dialog).getByRole('button', { name: 'common.save' });
		await userEvent.clear(name);
		expect(save).toBeDisabled();
		await userEvent.type(name, 'Store');
		await userEvent.click(save);
		expect(await within(dialog).findByRole('alert')).toHaveTextContent('This name is taken.');
		await userEvent.click(save);
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
		expect(workspaces.rename.mock.calls).toEqual([['shop', 'Store'], ['shop', 'Store']]);
	});

	it('finds the folder of a workspace again only when it is gone', async () => {
		const dialog = await edit({ missing: true });
		await userEvent.click(within(dialog).getByRole('button', { name: 'spaces.locate' }));
		expect(workspaces.locate.mock.calls).toEqual([['shop']]);
	});

	it('shows where a workspace is when its folder is there', async () => {
		const dialog = await edit();
		expect(within(dialog).getByText('/work/shop')).toBeInTheDocument();
		expect(within(dialog).queryByRole('button', { name: 'spaces.locate' })).not.toBeInTheDocument();
	});
});
