import { fireEvent, render, screen } from '@testing-library/react';
import { WorkspaceRenameInput } from '../../../src/renderer/src/pages/workspace/RenameInput';

it('leaves a name that starts or ends with a space alone until it is changed', () => {
	const onConfirm = jest.fn();
	render(<WorkspaceRenameInput name=" plan.md " busy={false} onCancel={jest.fn()} onConfirm={onConfirm} />);
	const input = screen.getByRole('textbox');
	fireEvent.keyDown(input, { key: 'Enter' });
	fireEvent.change(input, { target: { value: ' plans.md ' } });
	fireEvent.blur(input);
	expect(onConfirm.mock.calls).toEqual([[' plan.md '], ['plans.md']]);
});
