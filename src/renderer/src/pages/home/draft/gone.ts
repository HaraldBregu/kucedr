// Where a chat that was moved keeps its draft now; null once the chat or the workspace is deleted, so a text that comes late is not kept.
export const draftSpaces = new Map<string, string | null>();
