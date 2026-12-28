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
/** Class names an element may not carry by hand, in a literal or in a template. */
const byHand = (pattern, message) => ({
  selector: `:matches(JSXAttribute[name.name=/lassName$/] Literal[value=/${pattern}/], JSXAttribute[name.name=/lassName$/] TemplateElement[value.raw=/${pattern}/])`,
  message,
});
const HAND_WRITTEN_STYLES = [
  byHand(
    '(^|\\s|:)text-[3-9]xl(\\s|$)',
    'A main figure is HEADLINE_AMOUNT_CLASS, one size on every page (docs/design-system.md, Figures).',
  ),
  byHand(
    '(^|\\s|:)uppercase(\\s|$)',
    'Labels are in sentence case: GROUP_LABEL_CLASS (docs/design-system/foundations.md, Type).',
  ),
  byHand(
    '(^|\\s|:)bg-(positive|negative|warning|info)-tint(\\s|$)',
    'Take BADGE_CLASS or WARNING_NOTICE_CLASS (docs/design-system.md, Notices, badges and loading).',
  ),
];
/** Elements a component draws for every page. The files that may draw one themselves follow. */
const BARE_TABLE = {
  selector: 'JSXOpeningElement[name.name="table"]',
  message: 'Draw a table of records with DataTable (docs/design-system.md, Tables).',
};
const BARE_TITLE = {
  selector: 'JSXOpeningElement[name.name="h1"]',
  message: 'Open the page with PageHeader (docs/design-system.md, The page header).',
};
const BARE_SELECT = {
  selector: 'JSXOpeningElement[name.name="select"]',
  message: 'Take ChoiceField, or Select from src/components/ui.',
};
/** Tables of another kind, each with a layout of its own: the design guide names them. */
const OTHER_TABLES = [
  'src/components/data-table.tsx',
  'src/app/transactions/transaction-list.tsx',
  'src/app/accounts/*/ledger-table.tsx',
  'src/app/accounts/*/tiles/*.tsx',
  'src/app/mortgages/*/page.tsx',
  'src/app/analytics/**/*.tsx',
];
/** Pages before the app shell, and a Transaction's, whose name heads the card it morphs from. */
const OTHER_TITLES = [
  'src/components/page-header.tsx',
  'src/app/login/login-form.tsx',
  'src/app/setup/page.tsx',
  'src/app/transactions/*/transaction-header.tsx',
];
/** Native dropdowns laid invisibly over their own trigger, or behind a shadcn Select. */
const OTHER_SELECTS = ['src/components/period-segments.tsx', 'src/components/choice-field.tsx'];

const refuse = (...selectors) => ({
  'no-restricted-syntax': ['error', ...HAND_WRITTEN_LOOKS, ...HAND_WRITTEN_STYLES, ...selectors],
});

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
      // Tinka, a local design canvas, and the experiments on its boards (TINKA.md).
      'tinka/**',
      'design/boards/**',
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
    rules: refuse(BARE_TABLE, BARE_TITLE, BARE_SELECT),
  },
  {
    files: OTHER_TABLES,
    rules: refuse(BARE_TITLE, BARE_SELECT),
  },
  {
    files: OTHER_TITLES,
    rules: refuse(BARE_TABLE, BARE_SELECT),
  },
  {
    files: OTHER_SELECTS,
    rules: refuse(BARE_TABLE, BARE_TITLE),
  },
  {
    // A Card's Period picker is a native dropdown over its trigger, among Analytics' tables.
    files: ['src/app/analytics/card-period.tsx'],
    rules: refuse(BARE_TITLE),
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
