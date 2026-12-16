# Folio offline project preview

Extract [Folio.zip](Folio.zip) and open **Folio.html** in a desktop browser. The interface is in Korean. [English walkthrough](../README.en.md) · [한국어 안내](../README.md)

The preview bundles the project screen and the sample launch data. It uses an in-memory store for the current tab. Reset, reload, or close the tab to discard edits. The preview does not include the journal, external integrations, or persistent project storage. CSV downloads include task names and owners. Check the file before sharing.

## Reproduce the download

Use Node.js 22 and npm in the repository root.

```sh
npm ci
node scripts/build-project-preview.mjs --check
```

The check builds in memory and compares the ZIP byte for byte. To update it after changing the project screen, run `npm run preview:build`. The archive contains a single HTML file with inline styles, scripts and third-party notices. [Build script](../scripts/build-project-preview.mjs) · [Browser adapter](browser.tsx)

## Test offline

With Chromium installed for Playwright, run the following from the repository root in a POSIX shell.

```sh
PLAYWRIGHT_SKIP_WEBSERVER=1 npx playwright test e2e/project-preview.spec.ts
```

The test opens the extracted file with network access and browser storage disabled. It checks all six views, a draft edit, filtered CSV export, reset, and layout at 320, 390 and 1440 pixels.
