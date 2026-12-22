This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building

CI builds the Android APK on GitHub Actions with Gradle (`expo prebuild` then `./gradlew assembleRelease`). See `.github/workflows/android.yml`. That way there's no Expo account or `EXPO_TOKEN` to set up. Merges to `main` publish the APK as the `latest` GitHub release.

EAS (`npx eas-cli@latest build`) is optional. Consider it later for store releases with proper signing or for iOS builds.

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Silsila Labs design system

- Shared colours, spacing, radii, typography, and touch targets for the React Native app (`src/theme.ts`, `src/widget/theme.ts`) come from `@silsilalabs/tokens/native` (`getNativePalette('sabr', 'light' | 'dark' | 'black')`). Raised surfaces use the palette's `shadows` (`sm`, `md`, `lg`, `xl` from the tokens' `shadows`) instead of hand-written shadow and elevation values.
- The app's shared components in `src/components/ui.tsx` (Button, Card, Chip, Field, Input, Select, ActionSheet, SectionTitle) are React Native versions of `@silsilalabs/ui` components. Keep their sizes, borders, weights and colour roles in step with the library's CSS (`packages/ui/src/styles` in `silsilalabs/ui`); Button kinds use the library's names, so `ghost` is outlined and `text` is a bare text button.
- The public site in `website/` is a React + Vite app consuming `@silsilalabs/ui` (`brand="sabr"`).
- Use the [Sabr screen references and interaction specs](https://github.com/silsilalabs/ui/blob/main/docs/references/sabr.md) in `silsilalabs/ui`. Keep the phone, Watch, and public website scopes distinct. Confirm actual behavior against this product repository.
