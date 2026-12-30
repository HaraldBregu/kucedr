import { fireEvent, render, screen } from '@testing-library/react';
import { APP_EVENTS } from '../../../src/renderer/src/lib/events';
import { handleExternalLinkClick } from '../../../src/renderer/src/lib/external-links';

const openExternalUrl = jest.fn().mockResolvedValue(undefined);
const Link = ({ href }: { readonly href: string }): React.JSX.Element => (
	<a href={href} onClick={handleExternalLinkClick}>
		link
	</a>
);
const click = (href: string): boolean => {
	render(<Link href={href} />);
	return fireEvent.click(screen.getByText('link'));
};

beforeEach(() => {
	Object.assign(window, { app: { openExternalUrl } });
});

it('opens a web link in the system browser when the window has none to show', () => {
	expect(click('https://example.com/a')).toBe(false);
	expect(openExternalUrl).toHaveBeenCalledWith('https://example.com/a');
});

it('opens a web link once, in the browser of the window that takes it', () => {
	const take = jest.fn((event: Event) => event.preventDefault());
	window.addEventListener(APP_EVENTS.openLink, take);
	click('HTTPS://example.com/a');
	window.removeEventListener(APP_EVENTS.openLink, take);
	expect((take.mock.calls[0][0] as CustomEvent).detail).toBe('HTTPS://example.com/a');
	expect(openExternalUrl).not.toHaveBeenCalled();
});

it('never gives a mail address to the browser of the window', () => {
	const take = jest.fn((event: Event) => event.preventDefault());
	window.addEventListener(APP_EVENTS.openLink, take);
	click('mailto:a@example.com');
	window.removeEventListener(APP_EVENTS.openLink, take);
	expect(take).not.toHaveBeenCalled();
	expect(openExternalUrl).toHaveBeenCalledWith('mailto:a@example.com');
});

it.each(['file:///etc/passwd', 'vscode://file/x', '#/settings'])('asks nothing of the system for %s', (href) => {
	click(href);
	expect(openExternalUrl).not.toHaveBeenCalled();
});

it('scrolls to the note of its own reply when several replies have one of that name', () => {
	const scrolled: string[] = [];
	const scrollIntoView = Element.prototype.scrollIntoView;
	Element.prototype.scrollIntoView = function scroll(this: Element) {
		scrolled.push(this.textContent ?? '');
	};
	try {
		render(
			<>
				<article>
					<p id="notë 1">first</p>
				</article>
				<article>
					<p>
						<Link href="#not%C3%AB%201" />
					</p>
					<p id="notë 1">second</p>
				</article>
			</>
		);
		expect(fireEvent.click(screen.getByText('link'))).toBe(false);
	} finally {
		Element.prototype.scrollIntoView = scrollIntoView;
	}
	expect(scrolled).toEqual(['second']);
	expect(openExternalUrl).not.toHaveBeenCalled();
});
