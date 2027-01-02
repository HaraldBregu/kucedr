import tseslint from '@electron-toolkit/eslint-config-ts';
import eslintPluginReact from 'eslint-plugin-react';
import eslintPluginReactHooks from 'eslint-plugin-react-hooks';
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh';

export default tseslint.config(
	{
		ignores: [
			'**/node_modules',
			'**/dist',
			'**/.test-dist',
			'**/out',
			'**/scripts/*.cjs',
			'**/*.cjs',
			'.claude/worktrees/**',
			'project/**',
			'resources/plugins/**',
			'packages/icons/*.js',
		],
	},
	tseslint.configs.recommended,
	eslintPluginReact.configs.flat.recommended,
	eslintPluginReact.configs.flat['jsx-runtime'],
	{
		settings: {
			react: {
				version: '19.3',
			},
		},
	},
	{
		files: ['**/*.{ts,tsx}'],
		plugins: {
			'react-hooks': eslintPluginReactHooks,
			'react-refresh': eslintPluginReactRefresh,
		},
		rules: {
			...eslintPluginReactHooks.configs.recommended.rules,
			...eslintPluginReactRefresh.configs.vite.rules,
			'react/prop-types': 'off',
			'react-hooks/set-state-in-effect': 'off',
			'@typescript-eslint/explicit-function-return-type': 'off',
			'@typescript-eslint/no-unused-vars': [
				'error',
				{ argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
			],
			'@typescript-eslint/no-explicit-any': 'warn',
			'@typescript-eslint/no-unsafe-function-type': 'warn',
			'@typescript-eslint/no-require-imports': 'warn',
			'react-refresh/only-export-components': 'warn',
		},
	},
	{
		files: ['packages/icons/**/*.js'],
		rules: { '@typescript-eslint/explicit-function-return-type': 'off' },
	},
	{
		files: ['src/main/agent/**'],
		rules: {
			'no-restricted-imports': [
				'error',
				{ patterns: [{ group: ['**/bots/**'], message: 'The bots have a harness of their own; the main agent reaches them through Staff.' }] },
			],
		},
	},
	{
		files: ['src/main/bots/**'],
		rules: {
			'no-restricted-imports': [
				'error',
				{ patterns: [{ group: ['**/agent/agent'], message: 'The bots run on their own harness, not on the main agent.' }] },
			],
		},
	}
);
