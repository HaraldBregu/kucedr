// Bot chats started by the main agent or another bot: session id to the caller ("main" or a bot id).
// They stay out of the chat lists and show only in the bot's history.
export const delegatedSessions = new Map<string, string>();
