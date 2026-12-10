// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      'dist/*',
      'website/*',
      'android/*',
      'ios/*',
      'wear/*',
      '.expo/*',
      'node_modules/*',
      'server/*',
      // Copied into src/ only when taking screenshots, so its imports don't resolve here (also excluded from tsconfig).
      'scripts/screenshots/*',
    ],
  },
  {
    rules: {
      // The app doesn't use the React Compiler. These compiler-readiness checks flag the standard
      // Animated.Value-in-useRef pattern and Math.random() confetti; keep them visible, not blocking.
      'react-hooks/refs': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      // React Native <Text> has no HTML entity pitfalls; apostrophes in copy are fine.
      'react/no-unescaped-entities': 'off',
      // Flags render-prop factories like the tab bar icon; React DevTools names them anyway.
      'react/display-name': 'off',
      // TypeScript already checks namespace members; this rule misses enums re-exported by expo-notifications.
      'import/namespace': 'off',
    },
  },
  {
    files: ['scripts/**/*.js'],
    languageOptions: { globals: { __dirname: 'readonly' } },
  },
]);
