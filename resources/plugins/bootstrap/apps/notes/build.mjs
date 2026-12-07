import { build } from 'esbuild';

await build({
	entryPoints: ['src/editor.mjs'],
	bundle: true,
	minify: true,
	format: 'iife',
	outfile: 'dist/editor.js',
});
