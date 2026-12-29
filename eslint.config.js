import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const passItIn = 'Core code must stay predictable. Pass this in from outside.';

export default tseslint.config(
  { ignores: ['dist', '.wrangler', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ['src/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['src/core/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['**/web/**', '**/server/**', '**/simulator/**'] },
      ],
      'no-restricted-globals': [
        'error',
        ...['fetch', 'indexedDB', 'localStorage', 'crypto', 'setTimeout', 'window', 'document'].map(
          (name) => ({
            name,
            message: passItIn,
          }),
        ),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: passItIn },
        { object: 'Math', property: 'random', message: passItIn },
      ],
    },
  },
);
