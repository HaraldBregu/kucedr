const { transformSync } = require('esbuild');

module.exports = {
	process(sourceText, sourcePath) {
		return {
			code: transformSync(sourceText, { format: 'cjs', loader: 'js', sourcefile: sourcePath }).code,
		};
	},
};
