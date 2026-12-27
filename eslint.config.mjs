import js from '@eslint/js';
import globals from 'globals';
import { appScriptOnly } from './tools/inline-scripts.mjs';

/* Runs ESLint on the inline app script inside index.html, at its real line numbers. */
const inlineScript = {
  meta: { name: 'inline-script' },
  /** @param {string} text */
  preprocess: text => [{ text: appScriptOnly(text), filename: 'app.js' }],
  /** @param {any[][]} messages */
  postprocess: messages => messages.flat(),
};

const common = {
  ...js.configs.recommended.rules,
  'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', destructuredArrayIgnorePattern: '^_' }],
  'no-empty': ['error', { allowEmptyCatch: true }],
};
const localDate = {
  selector: 'CallExpression[callee.property.name=/^(get|set)(Day|Date|Month|FullYear|Hours|Minutes)$/]',
  message: 'Reads the date in the machine\'s own timezone. The schedule is in Norwegian time: use todayDateStr(), or getUTC* on a date built in UTC.',
};

export default [
  { ignores: ['.check/', 'node_modules/', 'test-results/', 'playwright-report/'] },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  { files: ['index.html'], plugins: { app: { processors: { inline: inlineScript } } }, processor: 'app/inline' },
  {
    files: ['index.html/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser, d3: 'readonly', topojson: 'readonly', WORLD_TOPO: 'readonly' } },
    rules: {
      ...common,
      'no-restricted-syntax': ['error', localDate],
      'no-restricted-globals': ['error', { name: 'localStorage', message: 'Use store.get/json/set: raw localStorage throws when blocked, full or corrupted, and that aborts the whole app.' }],
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: { globals: globals.node },
    rules: { ...common, 'no-restricted-syntax': ['error', localDate] },
  },
  {
    files: ['scripts/fetch-*.mjs'],
    rules: {
      'no-restricted-globals': ['error', { name: 'fetch', message: 'Use getJSON/getText from lib.mjs: they retry, and fail loudly instead of returning nothing.' }],
      'no-restricted-imports': ['error', { paths: [
        { name: 'node:fs', importNames: ['writeFileSync', 'writeFile', 'default'], message: 'Use writeData from lib.mjs: it never drops matches we already had.' },
        { name: 'fs', message: 'Use lib.mjs.' }, { name: 'node:fs/promises', message: 'Use lib.mjs.' }] }],
    },
  },
  { files: ['test/e2e/**', 'test/helpers/app.mjs'], languageOptions: { globals: globals.browser } },
  { files: ['sw.js'], languageOptions: { sourceType: 'script', globals: globals.serviceworker }, rules: common },
];
