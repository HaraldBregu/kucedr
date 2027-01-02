import { render, screen } from '@testing-library/react';
import { CodingModel } from '../../../src/renderer/src/pages/settings/pages/coding/Model';

const coder = { listModels: jest.fn(), getSettings: jest.fn(), saveSettings: jest.fn() };

beforeEach(() => {
	coder.listModels.mockReset().mockResolvedValue({ providers: [{ id: 'pi', name: 'Pi', configured: true, models: [{ id: 'fast', name: 'Fast' }] }] });
	coder.getSettings.mockReset().mockResolvedValue({ harness: 'pi', providerId: 'pi', modelId: 'fast' });
	Object.assign(window, { coder });
});

it('shows the model the coding agent runs on', async () => {
	render(<CodingModel harness="pi" name="Pi" empty="Sign in to list its models." />);
	expect(await screen.findByText('Fast')).toBeInTheDocument();
});

it.each(['listModels', 'getSettings'] as const)('says that there are no models to pick when they cannot be read: %s', async (call) => {
	coder[call].mockRejectedValue(new Error('The program does not start.'));
	render(<CodingModel harness="pi" name="Pi" empty="Sign in to list its models." />);
	expect(await screen.findByText('Sign in to list its models.')).toBeInTheDocument();
	expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
