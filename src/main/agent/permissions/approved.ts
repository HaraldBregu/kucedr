import { AsyncLocalStorage } from 'node:async_hooks';
import type { PermissionGrant } from './permission_resolution';

export const approvedGrants = new AsyncLocalStorage<readonly PermissionGrant[]>();
