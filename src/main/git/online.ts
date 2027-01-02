import { isPrivacyEnabled } from '../privacy/state';
import { currentWorkspace } from '../workspaces/current';

export const canGoOnline = (): boolean => !isPrivacyEnabled() && !currentWorkspace().case;
