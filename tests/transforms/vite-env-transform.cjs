const tsJest = require('ts-jest').default;

const mainTransformer = tsJest.createTransformer({
	tsconfig: 'tsconfig.node.json',
	useESM: false,
});

const rendererTransformer = tsJest.createTransformer({
	tsconfig: 'tsconfig.web.json',
	useESM: false,
});

function rewriteViteEnv(sourceText) {
	return sourceText
		.replace(/\bimport\.meta\.env\b/g, 'globalThis.__VITE_ENV__')
		.replace(/\bimport\.meta\.glob\b/g, 'globalThis.__VITE_GLOB__');
}

function transformerFor(sourcePath) {
	return sourcePath.includes('/src/renderer/') ? rendererTransformer : mainTransformer;
}

module.exports = {
	// Keyed on the rewritten text, so a change to the rewrites above is not served from Jest's cache.
	getCacheKey(sourceText, sourcePath, transformOptions) {
		return transformerFor(sourcePath).getCacheKey(rewriteViteEnv(sourceText), sourcePath, transformOptions);
	},
	process(sourceText, sourcePath, jestConfig, transformOptions) {
		return transformerFor(sourcePath).process(
			rewriteViteEnv(sourceText),
			sourcePath,
			jestConfig,
			transformOptions
		);
	},
};
