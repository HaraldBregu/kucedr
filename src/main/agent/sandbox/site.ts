import { isIP } from 'node:net';
import { getDomain } from 'tldts';
import { SITE_HOST } from '../../../shared/sites';

export const isSite = (host: string): boolean =>
	SITE_HOST.test(host) && (host === 'localhost' || isIP(host) !== 0 || getDomain(host) !== null);
