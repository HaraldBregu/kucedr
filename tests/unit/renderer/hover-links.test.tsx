import { useRef, type ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ChatLink } from '../../../src/renderer/src/pages/home/components/links';
import { HoverLinks } from '../../../src/renderer/src/pages/home/panel/Hover';

const link: ChatLink = { kind: 'file', key: 'plan', path: '/work/plan.md', name: 'plan.md', parent: '/work' };
const onOpen = jest.fn();

function Chat(): ReactElement {
	const area = useRef<HTMLDivElement>(null);
	const composer = useRef<HTMLDivElement>(null);
	return (
		<div ref={area} data-testid="chat">
			<p>Answer</p>
			<div ref={composer}>Prompt</div>
			<HoverLinks area={area} composer={composer} links={[link]} previews={false} busy={false} onPreviews={jest.fn()} onOpen={onOpen} />
		</div>
	);
}

const hint = (): Element | null => document.querySelector('[data-slot="hover-links-hint"]');
const panel = (): HTMLElement | null => screen.queryByRole('complementary');

beforeEach(() => {
	onOpen.mockClear();
	render(<Chat />);
	jest.spyOn(screen.getByTestId('chat'), 'getBoundingClientRect').mockReturnValue({ right: 800 } as DOMRect);
});

it('shows only a mark until the pointer is at the right side of the chat', () => {
	expect(hint()).toBeInTheDocument();
	fireEvent.mouseMove(screen.getByText('Answer'), { clientX: 767 });
	expect(panel()).toBeNull();
	fireEvent.mouseMove(screen.getByText('Answer'), { clientX: 768 });
	expect(panel()).toHaveTextContent('plan.md');
	expect(hint()).toBeNull();
});

it('stays out of the way of the prompt and of a selection drawn to the side', () => {
	fireEvent.mouseMove(screen.getByText('Prompt'), { clientX: 790 });
	expect(panel()).toBeNull();
	fireEvent.mouseMove(screen.getByText('Answer'), { clientX: 790, buttons: 1 });
	expect(panel()).toBeNull();
});

it('stays while the pointer is on it, and goes with the pointer', () => {
	fireEvent.mouseMove(screen.getByText('Answer'), { clientX: 790 });
	fireEvent.mouseMove(panel()!, { clientX: 500 });
	expect(panel()).toBeInTheDocument();
	fireEvent.mouseMove(screen.getByText('Answer'), { clientX: 500 });
	expect(panel()).toBeNull();
	fireEvent.mouseMove(screen.getByText('Answer'), { clientX: 790 });
	fireEvent.mouseLeave(screen.getByTestId('chat'));
	expect(panel()).toBeNull();
});

it('opens what is clicked and closes', () => {
	fireEvent.mouseMove(screen.getByText('Answer'), { clientX: 790 });
	fireEvent.click(screen.getByText('plan.md'));
	expect(onOpen).toHaveBeenCalledWith(link);
	expect(panel()).toBeNull();
});
