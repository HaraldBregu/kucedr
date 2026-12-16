import { createHash } from 'node:crypto';
import { userDataLocation } from '../shared/user_data_location';

// ponytail: the port comes from the data folder's path, so every start asks for the same one; when another program holds it, that start takes a free port instead.
export function fixedPort(): number {
	return 49152 + (createHash('sha256').update(userDataLocation()).digest().readUInt16BE(0) % 16384);
}
