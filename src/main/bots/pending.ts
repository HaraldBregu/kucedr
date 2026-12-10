// Chats started under a bot before their first message creates them on disk: session id to bot id.
export const pendingBots = new Map<string, string>();
