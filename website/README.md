# Sabr website

Public site for Sabr Health Tracker, deployed to `sabr.silsilalabs.com` from the `website/` directory on Vercel. Built with React 19, TypeScript, Vite, and `@silsilalabs/ui` (`brand="sabr"`).

## Develop

```sh
cd website
npm ci
npm run dev
```

## Build & verify

```sh
cd website
npm run build
```

`npm run build` runs `tsc --noEmit`, `vite build`, and `node build.mjs`, which checks that:

- all screenshots in `src/shots.ts` exist under `dist/shots/<version>/` as one coherent versioned set,
- bundled Inter `.woff2` font files are present,
- `dist/index.html` declares the canonical URL `https://sabr.silsilalabs.com/`, and
- no legacy `sabr-med-tracker`, `sabr.danishali.dev`, or `Nunito` references appear in the built assets.

Serverless endpoints in `api/` (`/api/latest` and `/download` -> `/api/download`) remain unchanged.
