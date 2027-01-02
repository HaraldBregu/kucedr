export const APP_SCHEME = 'kucedr';
export const AUTH_CALLBACK_URL = `${APP_SCHEME}://auth/callback`;
export const CREDITS_HOST = 'credits';
export const LOCAL_RESOURCE_SCHEME = 'local-resource';
export const APP_RESOURCE_SCHEME = 'kucedr-app';

// The host picks how main resolves the path: workspace files or absolute media paths.
export const LOCAL_AGENT_HOST = 'agent';
export const LOCAL_FILE_HOST = 'file';
export const LOCAL_AGENT_URL = `${LOCAL_RESOURCE_SCHEME}://${LOCAL_AGENT_HOST}/`;
export const LOCAL_FILE_URL = `${LOCAL_RESOURCE_SCHEME}://${LOCAL_FILE_HOST}/`;
