// ESLint 9 flat config for the NestJS API.
//
// Wired directly from @eslint/js + @typescript-eslint/{parser,eslint-plugin}
// (the `typescript-eslint` meta package is not installed) with
// eslint-config-prettier switching off formatting rules that would fight
// Prettier. Formatting itself is Prettier's job (`npm run format` at the
// workspace root), so eslint-plugin-prettier is intentionally not enabled
// here: `lint --fix` must never rewrite formatting across the whole tree.
import js from '@eslint/js';
import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';

export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'prisma/migrations/**'],
  },
  js.configs.recommended,
  {
    files: ['{src,test}/**/*.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
      globals: {
        ...globals.node,
        ...globals.jest,
      },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
    },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      // TypeScript already reports undefined identifiers; the core rule
      // misfires on type-only names.
      'no-undef': 'off',
      // NestJS relies on decorators + DI patterns these rules dislike.
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  prettierConfig,
];
