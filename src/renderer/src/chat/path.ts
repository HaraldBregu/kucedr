import { matchPath } from 'react-router-dom';

// The address of a bot's chat.
export const botPath = (bot: string, session: string): string => `/bots/${encodeURIComponent(bot)}/${encodeURIComponent(session)}`;

// The session of the bot chat an address names.
export const botPathSession = (pathname: string): string | undefined => matchPath('/bots/:botId/:sessionId', pathname)?.params.sessionId;

// Whether the page shows a chat: the main agent's at /home, a bot's at its own address.
export const isChatPath = (pathname: string): boolean => pathname === '/home' || botPathSession(pathname) !== undefined;
