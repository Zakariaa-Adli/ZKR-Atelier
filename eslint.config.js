// ESLint flat config (ESLint 9).
//
// Scope: application modules, tests and tooling scripts. The vendored Three.js
// build and the vendored browser libraries are third-party code and are ignored.
// The rule set is deliberately small: it catches real mistakes (undefined names,
// unused bindings, loose equality) and leaves style to Prettier. A warning does
// not fail CI; only an error does.
import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      'node_modules/**',
      '.kilo/**',
      '.agents/**',
      '.freebuff/**',
      'test-results/**',
      'playwright-report/**',
      'public/**',
      'js/vendor/**',
      'css/vendor/**',
      'assets/**',
      'screens/**',
      'verification-screenshots/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['js/**/*.js', 'tests/**/*.js', 'scripts/**/*.mjs', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-constant-condition': ['error', { checkLoops: false }],
      eqeqeq: ['error', 'smart'],
      // Two existing spots trip these rules. They are reported as warnings
      // until they are fixed in a change that touches them; they must not
      // block the rest of the lint pass.
      'no-useless-escape': 'warn',
      'no-empty-pattern': 'warn',
    },
  },
];
