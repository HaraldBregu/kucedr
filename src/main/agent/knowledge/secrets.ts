const PRIVATE_KEY =
	/-----(?:BEGIN|END) [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|PuTTY-User-Key-File-\d+:|Private-Lines: \d+/;
export const ASSIGNED_SECRET =
	/(?:["']?(?:api[_-]?key|access[_-]?token|client[_-]?secret|password|refresh[_-]?token|authorization)["']?)\s*[:=]\s*["']?(?:(?:Bearer|Basic)\s+)?((?:(?!\\[nrt])[^\s"',}]){8,})/i;
export const LABELLED_SECRET =
	/(?:(?<![A-Za-z])(?:pwd|PWD)|passwd|PASSWD|[Ss]ecret(?:[_-]?[Kk]ey)?|SECRET(?:_KEY)?(?:_BASE)?|[Tt]oken|TOKEN)(?:\\?["'])?\s*[:=]\s*(?:\\?["']|(?<=[A-Z]=)|(?![\w$]+(?:\??\.[\w$]|[([])|\w+Array\b))(?![/~$]|[A-Za-z]:[\\/])(?=[^\s"',}\d]{0,200}\d)((?:(?!\\[nrt"'])[^\s"',}]){8,})/;
export const TOKEN =
	/\b(?:sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{20,}|(?:hf|npm)_[A-Za-z0-9]{30,}|ya29\.[A-Za-z0-9_-]{20,}|(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/;
export const KEY =
	/\b(?:xai-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{35}|(?:sk_(?:live|test)|rk_live)_[A-Za-z0-9]{16,}|xox[abprs]-[A-Za-z0-9-]{10,})(?![A-Za-z0-9_-])/;
export const AWS_SECRET =
	/(?:\bAKIA[0-9A-Z]{16}\b[^A-Za-z0-9/+]{1,20}|(?:aws_?)?secret_?access_?key["']?\s*[:=]\s*["']?)([A-Za-z0-9/+]{40})(?![A-Za-z0-9/+=])/i;
export const URL_PASSWORD = /(?<![a-z0-9+.-])[a-z][a-z0-9+.-]*:\/\/[^\s:/?#@]*:(?![$<{])([^\s/?#@]+)@/i;

export function containsSecret(content: string): boolean {
	return [PRIVATE_KEY, ASSIGNED_SECRET, TOKEN, KEY, AWS_SECRET, URL_PASSWORD].some((pattern) =>
		pattern.test(content)
	);
}
