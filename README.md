# @leesei/ptcg-set-viewer

Index downloaded Pokémon TCG set folders (`.webp` images from `ptcg-set-downloader` + `ptcg-set-renamer`) and serve a browser viewer for one or more series.

## Installation

Install globally from npm:

```sh
npm install -g @leesei/ptcg-set-viewer
```

Or run it without installing:

```sh
npx @leesei/ptcg-set-viewer <folder> --index-only
npx @leesei/ptcg-set-viewer <folder>
```

## Usage

```text
ptcg-set-viewer <folder> --index-only
ptcg-set-viewer <folder> [--host <host>] [--port <port>]
```

### Generate an index

```sh
ptcg-set-viewer "cards/M4 Ninja Spinner" --index-only
```

Scans the series folder non-recursively and writes/overwrites `<folder>/viewer-index.json`:

- Main cards: top-level files matching `^[A-Za-z0-9]{2,6}-(\d{3}|GRA|FIR|WAT|LIG|PSY|FIG|DAR|MET)\.webp$`. Labels drop the `.webp` extension (e.g. `M4-001`).
- Connected Illustration: `connected-illustration/` files matching `^\d{3}(_\d{3})+\.webp$`. Labels join all numeric groups with ` / ` (e.g. `086 / 087 / 114`). The section is omitted when there are no matches.
- Files and directories starting with `.` or `_` are ignored when building card lists; `_cover.webp` is used only as the series cover.
- Items are sorted naturally by filename. A valid index is written even when no cards match.
- `cover` is `"_cover.webp"` when that file exists directly in the series folder, otherwise `null`.

### Serve the viewer

```sh
ptcg-set-viewer "cards"
```

Recursively finds every directory containing `viewer-index.json` under the given folder (including the folder itself), reads those indexes as-is, and serves a browser viewer. Defaults: `--host 127.0.0.1`, `--port 3000`. The URL is printed; the browser is not opened automatically.

- Fails fast if no series folders are found or if a discovered index is malformed/unreadable.
- Landing page (`/`) shows a grid of discovered series with their cover image (or a bundled Pokémon-themed placeholder SVG when no cover exists) and folder name.
- Each series page renders its sections in a responsive, lazy-loaded grid with labels beneath images; clicking an image opens the full-size file in a new tab.
- Only `GET`/`HEAD` requests are served; file access is confined to the served root folder (path traversal and symlink escapes are rejected).

## `viewer-index.json`

```json
{
  "version": 1,
  "generatedAt": "2026-12-24T00:00:00.000Z",
  "cover": "_cover.webp",
  "sections": [
    {
      "id": "cards",
      "title": "Cards",
      "items": [{ "file": "M4-001.webp", "label": "M4-001" }]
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

## Development

Requires [Bun](https://bun.sh/).

```sh
bun install
bun run typecheck
bun test
bun run build
```

The entry point is `ptcg-set-viewer.ts`; modules live in `src/`, tests in `tests/`, and the publishable CLI is built to `dist/ptcg-set-viewer.js` for Node.js ≥ 20.18.1.

## License

MIT
