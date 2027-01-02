import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import { RemoteImage } from '../../../src/renderer/src/components/remote-image';
import { REMOTE_IMAGES_OFF } from '../../../src/shared/remote';

const remoteImage = jest.fn();
const address = 'https://tracker.example/pixel.png?user=1';

beforeAll(async () => {
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => {
	remoteImage.mockReset();
	Object.assign(window, { app: { remoteImage } });
});

it('contacts the site of an image only after a click', async () => {
	remoteImage.mockResolvedValue('data:image/png;base64,AA==');
	render(<RemoteImage src={address} alt="Chart" />);
	expect(screen.queryByRole('img')).not.toBeInTheDocument();
	expect(remoteImage).not.toHaveBeenCalled();
	const button = screen.getByRole('button', { name: 'Load image' });
	expect(button).toHaveAttribute('title', address);
	await userEvent.setup().click(button);
	expect(await screen.findByRole('img', { name: 'Chart' })).toHaveAttribute('src', 'data:image/png;base64,AA==');
	expect(remoteImage.mock.calls).toEqual([[address]]);
});

it('asks again when the message turns to another address', async () => {
	remoteImage.mockResolvedValue('data:image/png;base64,AA==');
	const { rerender } = render(<RemoteImage src={address} />);
	await userEvent.setup().click(screen.getByRole('button'));
	expect(document.querySelector('img')).not.toBeNull();
	rerender(<RemoteImage src="https://other.example/b.png" />);
	expect(document.querySelector('img')).toBeNull();
	expect(screen.getByRole('button', { name: 'Load image' })).toBeInTheDocument();
	expect(remoteImage).toHaveBeenCalledTimes(1);
});

it('says whether an image failed or is not allowed here, and can be tried again', async () => {
	const user = userEvent.setup();
	remoteImage.mockRejectedValueOnce(new Error('404')).mockRejectedValueOnce(new Error(REMOTE_IMAGES_OFF));
	render(<RemoteImage src={address} />);
	await user.click(screen.getByRole('button', { name: 'Load image' }));
	await user.click(await screen.findByRole('button', { name: 'Image unavailable, try again' }));
	expect(await screen.findByRole('button', { name: 'Remote images are off in this workspace' })).toBeInTheDocument();
	expect(document.querySelector('img')).toBeNull();
});

it.each(['javascript:alert(1)', 'file:///etc/passwd', 'ftp://example.com/a.png', '//tracker.example/a.png', 'tracker.png'])(
	'never loads %s',
	(src) => {
		render(<RemoteImage src={src} />);
		expect(document.querySelector('img[src^="javascript:"], img[src^="file:"], img[src^="ftp:"], img[src^="//"], img[src="tracker.png"]')).toBeNull();
		expect(remoteImage).not.toHaveBeenCalled();
	}
);

it.each([
	['/Users/me/100%25%20done/a.png', 'local-resource://file/Users/me/100%25%20done/a.png'],
	['/Users/me/what?#1.png', 'local-resource://file/Users/me/what%3F%231.png'],
])('shows the picture on this computer that %s names', (src, address) => {
	render(<RemoteImage src={src} alt="Local" />);
	expect(screen.getByRole('img', { name: 'Local' })).toHaveAttribute('src', address);
});

it('shows an image of the library at once', () => {
	render(<RemoteImage src="data:image/png;base64,AA==" alt="Local" />);
	expect(screen.getByRole('img', { name: 'Local' })).toHaveAttribute('src', 'data:image/png;base64,AA==');
});
