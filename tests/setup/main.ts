process.env.KUCEDR_E2E_DATA_ROOT ??= `/tmp/kucedr-jest-${process.pid}`;
(globalThis as typeof globalThis & { __VITE_ENV__?: Record<string, unknown> }).__VITE_ENV__ ??= {};
Object.assign(globalThis, {
	__APP_VERSION__: '0.0.0-test',
	__APP_HOMEPAGE__: 'https://github.com/example/kucedr',
	__APP_MAIN__: './out/main/index.js',
});
