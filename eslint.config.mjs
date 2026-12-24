import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';

/** Class names a page may not write by hand: the design system's own primitives hold them. */
const HAND_WRITTEN_LOOKS = [
  {
    selector:
      ':matches(JSXAttribute[name.name=/lassName$/] Literal[value=/(^|\\s|:)(no-)?underline(\\s|$)/], JSXAttribute[name.name=/lassName$/] TemplateElement[value.raw=/(^|\\s|:)(no-)?underline(\\s|$)/])',
    message:
      'Take a link from the design system: TEXT_LINK_CLASS, ROW_LINK_CLASS, GoLink, BackLink or FigureLink (docs/design-system.md, Buttons and links).',
  },
  {
    selector:
      'JSXElement[openingElement.name.name=/^(Link|GuardedLink|GoLink|a|button|Button|summary)$/] > JSXText[value=/[←→↑↓↗✕]\\s*$|^\\s*[←→↑↓↗✕]/]',
    message: 'Draw an arrow or a cross with Icon, never as a typed character.',
  },
  {
    selector: 'JSXAttribute[name.name="type"] Literal[value="checkbox"]',
    message:
      'Take Checkbox from src/components/ui, or HeaderCheckbox and RowCheckboxCell in a list.',
  },
];
/** A table of records is a DataTable: a bare one has neither its look nor its fold on a phone. */
const BARE_TABLE = {
  selector: 'JSXOpeningElement[name.name="table"]',
  message: 'Draw a table of records with DataTable (docs/design-system.md, Tables).',
};
/** Tables of another kind, each with a layout of its own: the design system names them. */
const OTHER_TABLES = [
  'src/components/data-table.tsx',
  'src/app/transactions/transaction-list.tsx',
  'src/app/accounts/*/ledger-table.tsx',
  'src/app/accounts/*/tiles/*.tsx',
  'src/app/mortgages/*/page.tsx',
  'src/app/analytics/**/*.tsx',
];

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
    files: ['src/app/**/*.tsx', 'src/components/**/*.tsx'],
    rules: { 'no-restricted-syntax': ['error', ...HAND_WRITTEN_LOOKS, BARE_TABLE] },
  },
  {
    files: OTHER_TABLES,
    rules: { 'no-restricted-syntax': ['error', ...HAND_WRITTEN_LOOKS] },
  },
  {
    files: ['src/components/bulk-edit/row-selection.tsx'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    // CLI scripts and test harness report progress on stdout.
    files: ['scripts/**', 'test/**', 'e2e/**'],
    rules: { 'no-console': 'off' },
  },
];

export default config;
