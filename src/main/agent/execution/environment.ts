import { TELEMETRY_OPT_OUTS } from './optouts';

const INHERITED =/^(?:PATH|HOME|USER|LOGNAME|LANG|LC_[A-Z_]+|TERM|COLORTERM|TMPDIR|TMP|TEMP|SystemRoot|WINDIR|ComSpec|PATHEXT|APPDATA|LOCALAPPDATA|USERPROFILE)$/i;
const BOOTSTRAP = /^(?:NODE_OPTIONS|NODE_PATH|ELECTRON_RUN_AS_NODE|ELECTRON_NO_ASAR|LD_.*|DYLD_.*|BASH_ENV|ENV|SHELLOPTS|BASHOPTS|ZDOTDIR)$/i;
// The sandbox launcher runs outside the sandbox and finds its programs through these, so a caller
// may never set them; a name outside the portable set could be an exported shell function.
const LAUNCHER = /^(?:PATH|PATHEXT|ComSpec|SystemRoot|WINDIR|IFS|PS4|PROMPT_COMMAND|BASH_FUNC_.*|GCONV_PATH|LOCPATH|NLSPATH)$/i;
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function commandEnvironment(input: Record<string, string> = {}, inherited: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
	const result: NodeJS.ProcessEnv = { ...TELEMETRY_OPT_OUTS };
	for (const [key, value] of Object.entries(inherited)) {
		if (INHERITED.test(key) && !BOOTSTRAP.test(key)) result[key] = value;
	}
	for (const [key, value] of Object.entries(input)) {
		if (!NAME.test(key)) throw new Error(`Command environment variable name ${key} is not allowed.`);
		if (BOOTSTRAP.test(key) || LAUNCHER.test(key))
			throw new Error(`Command environment cannot override bootstrap variable ${key}.`);
		result[key] = value;
	}
	return result;
}
