import { lookup } from 'node:dns';
import type { LookupFunction } from 'node:net';
import { privateAddress } from '../../private';

export const pinned: LookupFunction = (host, options, done) =>
	lookup(host, { ...options, all: true }, (error, addresses) => {
		if (error) return done(error, []);
		if (!addresses.length || addresses.some(({ address }) => privateAddress(address)))
			return done(new Error('Private addresses are not allowed.'), []);
		if (options.all) return done(null, addresses);
		done(null, addresses[0].address, addresses[0].family);
	});
