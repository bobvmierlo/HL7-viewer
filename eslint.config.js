import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/dev-dist/**',
      '**/dist-offline/**',
      '**/node_modules/**',
      'scripts/defs-gen/.venv/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Privacy guard: no ad-hoc network APIs in app code. Definitions are bundled assets.
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Netwerkverkeer is niet toegestaan (privacy by design).' },
        {
          name: 'XMLHttpRequest',
          message: 'Netwerkverkeer is niet toegestaan (privacy by design).',
        },
        { name: 'WebSocket', message: 'Netwerkverkeer is niet toegestaan (privacy by design).' },
        { name: 'EventSource', message: 'Netwerkverkeer is niet toegestaan (privacy by design).' },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'navigator',
          property: 'sendBeacon',
          message: 'Netwerkverkeer is niet toegestaan.',
        },
      ],
    },
  },
  {
    files: ['**/*.config.{js,ts}', '**/e2e/**', '**/scripts/**/*.{js,mjs}'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-restricted-globals': 'off' },
  },
);
