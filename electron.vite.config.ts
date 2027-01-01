import { resolve } from 'path';
import { tmpdir } from 'os';
import { defineConfig, externalizeDepsPlugin, loadEnv } from 'electron-vite';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';
import pkg from './package.json';
import { execFileSync } from 'child_process';
import { existsSync } from 'fs';

const cloudEnv = { ...loadEnv('production', __dirname, 'SUPABASE_'), ...process.env };

export default defineConfig({
	main: {
		// V8 keeps a file with any other character at two bytes each.
		esbuild: { charset: 'ascii' },
		// Inline cloud config from the build environment, falling back to the root
		// .env file so packaged builds (which never read .env) stay configured.
		define: {
			...Object.fromEntries(
				['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY']
					.filter((key) => cloudEnv[key])
					.map((key) => [`process.env.${key}`, JSON.stringify(cloudEnv[key])])
			),
			'process.env.KUCEDR_NETWORK_CHECK': JSON.stringify(process.env.KUCEDR_NETWORK_CHECK === '1' ? '1' : ''),
			__APP_VERSION__: JSON.stringify(pkg.version),
			__APP_HOMEPAGE__: JSON.stringify(pkg.homepage),
			__APP_MAIN__: JSON.stringify(pkg.main),
		},
		plugins: [
			externalizeDepsPlugin(),
			{
				name: 'plugin-scripts',
				buildStart() {
					const scripts = pkg.workspaces
						.filter((workspace) => workspace.startsWith('resources/plugins/'))
						.map((workspace) => resolve(__dirname, workspace));
					for (const cwd of scripts) {
						if (!existsSync(cwd)) continue;
						execFileSync('npm', ['run', 'build'], {
							cwd,
							stdio: 'inherit',
							shell: process.platform === 'win32',
						});
					}
				},
			},
		],
		build: {
			rollupOptions: {
				input: {
					index: resolve(__dirname, 'src/main/index.ts'),
					// Coding-agent SDKs run in a utility process per turn (src/main/coding/harness/sdk.ts).
					coder: resolve(__dirname, 'src/main/coding/host/worker.ts'),
					// The agents daemon keeps bot chats' programs running apart from the app (src/main/daemon/client.ts).
					agents: resolve(__dirname, 'src/main/daemon/agents.ts'),
				},
				output: {
					format: 'es',
					entryFileNames: '[name].js',
				},
			},
		},
	},
	preload: {
		plugins: [externalizeDepsPlugin()],
		build: {
			target: 'node22',
			rollupOptions: {
				output: {
					format: 'cjs',
					entryFileNames: '[name].js',
				},
			},
		},
	},
	renderer: {
		esbuild: { charset: 'ascii' },
		// Keep Vite's dep pre-bundling cache outside the OneDrive-synced project
		// tree, otherwise OneDrive locks node_modules/.vite/deps files and Vite
		// fails to unlink them on startup (EBUSY: resource busy or locked).
		cacheDir: resolve(tmpdir(), 'kucedr-vite-cache'),
		publicDir: resolve(__dirname, './src/renderer/public'),
		resolve: {
			dedupe: ['react', 'react-dom'],
			alias: {
				'@': resolve(__dirname, './src/renderer/src'),
				'@utils': resolve(__dirname, './src/renderer/src/utils'),
				'@pages': resolve(__dirname, './src/renderer/src/pages'),
				'@store': resolve(__dirname, './src/renderer/src/store'),
				'@components': resolve(__dirname, './src/renderer/src/components'),
				'@icons': resolve(__dirname, './src/renderer/src/components/icons'),
				'@shared': resolve(__dirname, './src/shared'),
				'@resources': resolve(__dirname, 'resources'),
			},
		},
		define: {
			__APP_NAME__: JSON.stringify(pkg.productName),
			__APP_VERSION__: JSON.stringify(pkg.version),
			__APP_AUTHOR__: JSON.stringify(pkg.author),
			__APP_HOMEPAGE__: JSON.stringify(pkg.homepage),
			__APP_LICENSE__: JSON.stringify(pkg.license),
			__APP_LINKS__: JSON.stringify(pkg.links),
		},
		plugins: [
			react({ exclude: [/\/node_modules\//, /\/kucedr-vite-cache\/deps\//] }),
			tsconfigPaths({ ignoreConfigErrors: true }),
			{
				// The dev server injects React Refresh as an inline script; built pages have none.
				name: 'dev-inline-scripts',
				apply: 'serve',
				transformIndexHtml: (html) => html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"),
			},
			{
				// react-video-audio-player ships Tailwind v3 CSS whose unlayered
				// `*, :before, :after { --tw-*: 0 }` reset overrides the app's
				// layered Tailwind v4 utilities. Demote it to the lowest layer.
				name: 'vendor-css-layer',
				enforce: 'pre',
				transform(code, id) {
					if (id.includes('react-video-audio-player') && id.endsWith('.css')) {
						return { code: `@layer vendor {\n${code}\n}`, map: null };
					}
					return null;
				},
			},
		],
		build: {
			minify: 'esbuild',
			rollupOptions: {
				input: {
					index: resolve(__dirname, 'src/renderer/index.html'),
					app: resolve(__dirname, 'src/renderer/app.html'),
					bots: resolve(__dirname, 'src/renderer/bots.html'),
					browser: resolve(__dirname, 'src/renderer/browser.html'),
					channels: resolve(__dirname, 'src/renderer/channels.html'),
					terminal: resolve(__dirname, 'src/renderer/terminal.html'),
				},
				// Its regular expressions hold characters that would keep the large file it lands in at two bytes each.
				output: { manualChunks: (id) => (id.includes('/@tiptap/') ? 'tiptap' : undefined) },
			},
		},
	},
});
