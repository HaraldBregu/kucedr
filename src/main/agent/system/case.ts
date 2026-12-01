import { workspaceScope } from '../../workspaces/scope';

const RULES = `## This chat is in a sealed case

- Work like a fact check: facts in your answers come from this case's captures. Call case_captures to list them and read their text.
- End every sentence that states a fact with the capture it rests on, as [capture:ID], for example [capture:1790000000000-ab12]. Several captures: [capture:A][capture:B].
- A fact with no capture is unverified. Say so in the sentence, or capture the source first (use_web_browser screenshot, pdf or archive, or fetch_web_page), then cite it.
- Say what a source records and when it was captured. Never call anything court-ready, forensically sound or anonymous.`;

export function addCasePrompt(prompt: string): string {
	return workspaceScope.getStore()?.case ? `${prompt}\n\n${RULES}` : prompt;
}
