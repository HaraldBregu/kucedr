import { act, fireEvent, render, screen } from '@testing-library/react';
import { ChatSearch } from '../../../src/renderer/src/pages/home/Search';

const highlights = new Map<string, Set<Range>>();
let content: HTMLElement;
let scroll: { current: never };
const stopScroll = jest.fn();

const found = (name = 'chat-search'): string[] => [...(highlights.get(name) ?? [])].map(String);
const current = (): string | undefined => [...(highlights.get('chat-search-current') ?? [])][0]?.startContainer.parentElement?.id;
const box = (): HTMLElement => screen.getByRole('searchbox');
const type = (value: string): boolean => fireEvent.change(box(), { target: { value } });
const view = (props: Partial<Parameters<typeof ChatSearch>[0]> = {}) => <ChatSearch scroll={scroll} active refreshKey="" initialQuery="" {...props} />;

beforeEach(() => {
	highlights.clear();
	stopScroll.mockReset();
	Object.defineProperty(globalThis, 'Highlight', { configurable: true, value: class extends Set<Range> { constructor(...ranges: Range[]) { super(ranges); } } });
	Object.defineProperty(globalThis, 'CSS', { configurable: true, value: { highlights } });
	Object.defineProperty(HTMLElement.prototype, 'checkVisibility', { configurable: true, value(this: HTMLElement) { return !this.closest('[hidden]'); } });
	const viewport = document.body.appendChild(document.createElement('div'));
	content = viewport.appendChild(document.createElement('div'));
	content.innerHTML = '<div data-chat-turn data-chat-position="1"><p id="a">Costs $5.00 now</p></div><p id="gone" hidden>costs</p><div data-chat-turn data-chat-position="4"><p id="b">It COSTS more</p></div>';
	scroll = { current: { scrollRef: { current: viewport }, contentRef: { current: content }, stopScroll } as never };
});

afterEach(() => {
	document.body.replaceChildren();
	Reflect.deleteProperty(HTMLElement.prototype, 'checkVisibility');
});

describe('the search in a chat', () => {
	it('finds text in any case, not what is folded away, and goes round with Enter', () => {
		render(view());
		type(' costs ');
		expect(found()).toEqual(['Costs', 'COSTS']);
		expect(screen.getByText('1/2')).toBeInTheDocument();
		expect(current()).toBe('a');
		expect(stopScroll).toHaveBeenCalled();
		fireEvent.keyDown(box(), { key: 'Enter' });
		expect(current()).toBe('b');
		fireEvent.keyDown(box(), { key: 'Enter' });
		expect(current()).toBe('a');
		fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true });
		expect(screen.getByText('2/2')).toBeInTheDocument();
	});

	it('takes signs as they are written', () => {
		render(view());
		type('$5.0');
		expect(found()).toEqual(['$5.0']);
		type('.*');
		expect(found()).toEqual([]);
		expect(screen.getByText('0/0')).toBeInTheDocument();
	});

	it('starts at the message it was opened for', () => {
		render(view({ initialQuery: 'costs', initialPosition: 4 }));
		expect(current()).toBe('b');
		expect(screen.getByText('2/2')).toBeInTheDocument();
	});

	it('finds what was drawn anew', async () => {
		render(view({ initialQuery: 'costs' }));
		await act(async () => {
			content.querySelector('#a')?.replaceChildren('It costs, and costs');
		});
		expect(found()).toEqual(['costs', 'costs', 'COSTS']);
	});

	it('leaves no marks when it closes', () => {
		const { rerender, unmount } = render(view({ initialQuery: 'costs' }));
		rerender(view({ initialQuery: 'costs', active: false }));
		expect(found()).toEqual([]);
		expect(highlights.has('chat-search-current')).toBe(false);
		unmount();
		expect(highlights.size).toBe(0);
	});
});
