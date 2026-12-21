import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';

const config = [
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'next-env.d.ts',
      // Standalone packages and fixture scripts with their own tooling.
      'tools/**',
      'test/fixtures/**',
      // Agent tooling, including other agents' worktrees under .claude/worktrees, and the
      // skills vendored for other agents (their bundled scripts are not the app's code).
      '.claude/**',
      '.agents/**',
      '.github/skills/**',
    ],
  },
  {
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // `import { type A }` still loads the module for its side effects; `import type { A }`
      // does not. One such import from a client component pulled zod into the browser bundle.
      '@typescript-eslint/no-import-type-side-effects': 'error',
    },
  },
  {
    // CLI scripts and test harness report progress on stdout.
    files: ['scripts/**', 'test/**', 'e2e/**'],
    rules: { 'no-console': 'off' },
  },
];

export default config;
