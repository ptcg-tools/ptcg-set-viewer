# Prompt: Implement `ptcg-set-viewer`

Implement the `ptcg-set-viewer` CLI in this repository as a Bun/TypeScript project targeting Node.js ≥ 20.18.1. It indexes downloaded Pokémon TCG set folders (output of `ptcg-set-downloader` + a manual conversion to `.webp` + `ptcg-set-renamer`) and serves a browser viewer for one or more series.

## CLI

Use built-in `parseArgs` from `node:util`. Support two modes:

```sh
# Generate/overwrite <folder>/viewer-index.json for one series folder, then exit
ptcg-set-viewer <folder> --index-only

# Serve existing viewer-index.json files found recursively under <folder>
ptcg-set-viewer <folder> [--host <host>] [--port <port>]
```

- **Default (serve) mode**: recursively discover every directory under `<folder>` that contains a `viewer-index.json`, including `<folder>` itself. Read the existing indexes only — never regenerate, overwrite, or watch them. Default `--host` is `127.0.0.1` and default `--port` is `3000`. Validate `--port` is a valid port number. Print the URL to visit and do not auto-open a browser.
- Fail fast with a clear, non-zero error if no series folders (directories with `viewer-index.json`) are found, or if any discovered `viewer-index.json` is unreadable or malformed; include the offending path in the error.
- **`--index-only` mode**: scan the given series folder non-recursively, write/overwrite `<folder>/viewer-index.json`, print a short summary, and exit without starting the server.
- Reject missing/extra positional arguments and unknown flags with a usage message.

## Index generation (`viewer-index.json`)

Scan the series folder itself and its optional `connected-illustration/` subfolder:

- Ignore any file/directory whose name begins with `.` or `_` when building the card lists (for example `_cover.webp`, `download-index.json`, `renamer-report.json`).
- Only `.webp` images are matched; everything else (`.png`, `.jpg`, metadata JSON, non-matching names) is ignored.

### Main cards section

Files directly in the series folder matching:

```regex
^[A-Za-z0-9]{2,6}-(\d{3}|GRA|FIR|WAT|LIG|PSY|FIG|DAR|MET)\.webp$
```

- Section id: `cards`; title: `Cards`.
- `file`: relative filename, e.g. `M4-001.webp`.
- `label`: filename without the `.webp` extension, e.g. `M4-001`.

### Connected Illustration section

Files directly in `connected-illustration/` matching:

```regex
^\d{3}(_\d{3})+\.webp$
```

- Section id: `connected-illustration`; title: `Connected Illustration`.
- `file`: relative path, e.g. `connected-illustration/086_087_114.webp`.
- `label`: all underscore-separated numeric groups joined with ` / `, e.g. `086 / 087 / 114`.
- Omit this entire section when the folder is absent or has no matching files.

### Sorting, cover, and shape

- Sort items within each section naturally (numeric-aware) by filename so `M4-002` precedes `M4-010`.
- `cover`: `"_cover.webp"` if `_cover.webp` exists directly in the series folder, otherwise `null`.
- Always write a valid index, even when zero cards match (the `cards` section may be empty). Print a warning/summary when no cards are found.
- Output pretty-printed JSON with a trailing newline:

```json
{
  "version": 1,
  "generatedAt": "2026-12-24T00:00:00.000Z",
  "cover": "_cover.webp",
  "sections": [
    {
      "id": "cards",
      "title": "Cards",
      "items": [
        { "file": "M4-001.webp", "label": "M4-001" }
      ]
    },
    {
      "id": "connected-illustration",
      "title": "Connected Illustration",
      "items": [
        {
          "file": "connected-illustration/086_087_114.webp",
          "label": "086 / 087 / 114"
        }
      ]
    }
  ]
}
```

When there is no cover, `"cover": null`. Do not add extra parsed card metadata.

## Browser viewer and server

Use zero runtime dependencies: Node's built-in `node:http`, `node:fs/promises`, `node:path`, etc., and vanilla HTML/CSS/JS. Embed the viewer HTML/CSS/JS and placeholder SVG in the bundled CLI so `dist/ptcg-set-viewer.js` works standalone without runtime asset files.

### Server behavior

- Serve only `GET` and `HEAD` requests (return `405` otherwise); return `404` for unknown paths.
- Confine all file access to the served root folder: resolve paths safely against the root, reject traversal/symlink escapes, and URL-decode/encode paths correctly. Series folder names and file paths may contain spaces or special characters.
- Sort discovered series naturally by folder name/path.
- Serve the landing page at `/` and a card page for each series. Each series index's `file` paths resolve relative to that series folder; its cover resolves relative to that series folder too.
- Read indexes as-is when serving; do not regenerate or watch them.

### Landing page (`/`)

- Show a responsive grid of all discovered series.
- Each series card displays its cover image — `<series>/_cover.webp` when `cover` is `"_cover.webp"` and the file exists — or a bundled Pokémon-themed placeholder SVG (e.g. Poké Ball / trading-card motif, no external assets) when `cover` is `null` or missing.
- Label each card with the series folder name, e.g. `M4 Ninja Spinner`. No extra metadata (counts, dates).
- Clicking a series navigates to its card page. If the served root itself contains `viewer-index.json`, treat it as a normal series (the landing page still appears, with a one-card grid).

### Series card page

- Include a link back to the landing page.
- Render each section from the index with its title as a heading and a separate grid for its items.
- Use a responsive card grid with `loading="lazy"` images and the item's `label` displayed underneath the image.
- Clicking an image opens the full-size image file in a new tab.
- Render labels/titles as text safely (escape HTML); do not inject untrusted strings as markup.
- Keep the UI clean and mobile-friendly; no search, filtering, sorting controls, or lightbox modal are required.

## Project structure, tests, and docs

- Follow the sibling `ptcg-set-renamer` conventions: `ptcg-set-viewer.ts` as the CLI entry point, small modules under `src/` (e.g. CLI parsing, index generation, server/viewer assets), strict TypeScript, and `bun run typecheck` / `bun run build` working via the existing `package.json` scripts.
- Add a `test` script using `bun test` and tests that build temporary fixture folders (never rely on or mutate the sample dataset):
  - main-file regex and filtering (numeric + all energy codes, `.png` ignored, dot/underscore-prefixed files ignored);
  - connected-illustration matching and labels (including 3+ groups like `086_087_114.webp` → `086 / 087 / 114`), and omission when absent/empty;
  - main labels without extension, natural sorting, cover present vs `null`, valid zero-match index;
  - server discovery including nested series and root-as-series, failure when no series found, failure on malformed index, landing/series HTML rendering, static image serving with URL-encoded paths, path-traversal rejection, and placeholder fallback.
- Update `README.md` with usage for both modes, the `viewer-index.json` schema, and viewer behavior.
- Manually smoke-test against `prompt/testset/M4 Ninja Spinner/` (120 cards `M4-001.webp` … `M4-120.webp`, one `connected-illustration/086_087_114.webp`, no `_cover.webp`): `--index-only` should produce sections with labels `M4-001` … `M4-120`, `086 / 087 / 114`, and `"cover": null`; serving should show the placeholder cover on the landing page.
