import { getToolConfiguration } from '../agent/agent_store';

// Whether the bot tool is on in Settings: switched off, the main agent leads no bot and no bot sends another one work.
export const botToolOn = (): boolean => getToolConfiguration('chat', { kind: 'builtin', id: 'bot' }).permission !== 'deny';
