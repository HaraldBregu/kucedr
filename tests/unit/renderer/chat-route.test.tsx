import { act, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { HashRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { useFreshChat } from '../../../src/renderer/src/chat/fresh';
import { botPath, botPathSession, isChatPath } from '../../../src/renderer/src/chat/path';
import { useChatRoute } from '../../../src/renderer/src/chat/route';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { active } from '../../../src/renderer/src/spaces/active';
import { flush } from './flush';

let navigate: NavigateFunction;
let fresh: () => void;
let pick: (session: string) => void;

function Fresh() {
	const leave = useFreshChat();
	useEffect(() => void (fresh = leave), [leave]);
	return null;
}

function Window() {
	const location = useLocation();
	const [sessionId, setSessionId] = useState('first');
	const move = useNavigate();
	useEffect(() => {
		navigate = move;
		pick = setSessionId;
	}, [move]);
	useChatRoute(location, sessionId, setSessionId);
	return (
		<ChatSessionContext.Provider value={{ sessionId, setSessionId, setSessionTitle: () => undefined }}>
			<output data-testid="shown">{`${location.pathname} ${sessionId}`}</output>
			<Fresh />
		</ChatSessionContext.Provider>
	);
}

const shown = (): string | null => screen.getByTestId('shown').textContent;
const go = async (...to: unknown[]): Promise<void> => {
	await act(async () => void (navigate as (...to: unknown[]) => void)(...to));
	await flush();
};
const open = (): void => {
	window.history.replaceState({ key: crypto.randomUUID(), idx: 0, usr: null }, '', '#/home');
	render(<HashRouter><Window /></HashRouter>);
};

afterEach(() => {
	active.id = 'default';
});

it('gives each chat of a bot an address of its own', () => {
	expect(botPath('ada', 'one')).toBe('/bots/ada/one');
	expect(botPath('a/b', 'one')).toBe('/bots/a%2Fb/one');
	expect(botPathSession(botPath('a/b', 'one'))).toBe('one');
	expect(['/home', '/bots/ada/one'].map(isChatPath)).toEqual([true, true]);
	expect(['/bots', '/bots/ada', '/tasks/ada/one', '/library'].map(isChatPath)).toEqual([false, false, false, false]);
});

it('goes back and forward from chat to chat', async () => {
	open();
	await go('/bots/ada/one');
	expect(shown()).toBe('/bots/ada/one one');
	await go('/home', { state: { chat: 'second' } });
	expect(shown()).toBe('/home second');
	await go(-1);
	expect(shown()).toBe('/bots/ada/one one');
	await go(-1);
	expect(shown()).toBe('/home first');
	await go(2);
	expect(shown()).toBe('/home second');
});

it('keeps the open chat on a plain way home, and on a page that shows no chat', async () => {
	open();
	await go('/bots/ada/one');
	await go('/library');
	expect(shown()).toBe('/library one');
	await go('/home');
	expect(shown()).toBe('/home one');
});

it('shows the chat an entry went on with, not the one it began with', async () => {
	open();
	await act(async () => pick('later'));
	await go('/library');
	await go(-1);
	expect(shown()).toBe('/home later');
});

it('does not open the bot chat of another workspace on the way back', async () => {
	open();
	await go('/bots/ada/one');
	await go('/library');
	active.id = 'work';
	await act(async () => pick('of work'));
	await go(-1);
	expect(shown()).toBe('/home of work');
});

it('puts a new chat in the place of one that is gone, so back does not lead to it', async () => {
	open();
	await go('/bots/ada/one');
	await act(async () => fresh());
	const [place, session] = shown()!.split(' ');
	expect(place).toBe('/home');
	expect(session).toMatch(/^[\da-f-]{36}$/);
	await go(-1);
	expect(shown()).toBe('/home first');
});

it('changes the open chat without leaving a page that shows none', async () => {
	open();
	await go('/library');
	await act(async () => fresh());
	expect(shown()).toMatch(/^\/library [\da-f-]{36}$/);
});
