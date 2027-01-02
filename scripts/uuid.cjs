const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const HEADER = 32;
const LC_UUID = 0x1b;

module.exports = ({ electronPlatformName, appOutDir, arch, packager }) => {
	if (electronPlatformName !== 'darwin') return;
	const { id, productFilename } = packager.appInfo;
	const file = path.join(appOutDir, `${productFilename}.app`, 'Contents', 'MacOS', productFilename);
	const program = readFileSync(file);
	let offset = HEADER;
	for (let left = program.readUInt32LE(16); left > 0; left -= 1) {
		if (program.readUInt32LE(offset) === LC_UUID) {
			createHash('sha256').update(`${id} ${arch}`).digest().copy(program, offset + 8, 0, 16);
			writeFileSync(file, program);
			return;
		}
		offset += program.readUInt32LE(offset + 4);
	}
	throw new Error(`${file} has no build ID to replace.`);
};
