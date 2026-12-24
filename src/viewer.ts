import { ENERGY_CODE_SET } from "@leesei/ptcg-set-common";
import type { IndexItem, SeriesRecord } from "./types.ts";

export const PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 840" role="img" aria-label="Pokémon trading card placeholder">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1b2440"/>
      <stop offset="1" stop-color="#0d1224"/>
    </linearGradient>
    <linearGradient id="card" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffcb05"/>
      <stop offset="1" stop-color="#e3a600"/>
    </linearGradient>
  </defs>
  <rect width="600" height="840" rx="36" fill="url(#bg)"/>
  <rect x="44" y="44" width="512" height="752" rx="28" fill="none" stroke="url(#card)" stroke-width="10" stroke-opacity="0.85"/>
  <g transform="translate(300 390)">
    <circle r="150" fill="#f8f8f8" stroke="#131a2e" stroke-width="18"/>
    <path d="M-150 0a150 150 0 0 1 300 0Z" fill="#ee1515" stroke="#131a2e" stroke-width="18" stroke-linejoin="round"/>
    <path d="M-150 0h300" stroke="#131a2e" stroke-width="18"/>
    <circle r="48" fill="#f8f8f8" stroke="#131a2e" stroke-width="18"/>
    <circle r="20" fill="#f8f8f8" stroke="#131a2e" stroke-width="10"/>
  </g>
  <g fill="#ffcb05" opacity="0.85">
    <path d="M130 190l10 24 24 10-24 10-10 24-10-24-24-10 24-10z"/>
    <path d="M462 610l8 19 19 8-19 8-8 19-8-19-19-8 19-8z"/>
    <circle cx="480" cy="190" r="9"/>
    <circle cx="120" cy="640" r="7"/>
  </g>
  <text x="300" y="646" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="34" font-weight="700" letter-spacing="6" fill="#f8f8f8" opacity="0.9">PTCG SET</text>
</svg>`;

const VIEWER_CSS = `
:root {
  color-scheme: dark;
  --bg: #0b1020;
  --panel: #141b31;
  --border: #26314f;
  --text: #f3f6ff;
  --muted: #9aa7c7;
  --accent: #ffcb05;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  background: radial-gradient(circle at top, #17203c 0, var(--bg) 55%);
  color: var(--text);
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
main { max-width: 1400px; margin: 0 auto; padding: 32px 24px 64px; }
header { margin-bottom: 28px; }
h1 { margin: 0 0 8px; font-size: clamp(1.6rem, 3vw, 2.4rem); letter-spacing: 0.01em; }
h2 { margin: 36px 0 16px; font-size: 1.35rem; color: var(--accent); }
a { color: inherit; text-decoration: none; }
.back { display: inline-block; margin-bottom: 18px; color: var(--muted); font-size: 0.95rem; }
.back:hover { color: var(--accent); }
.series-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 24px;
}
.series-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 16px;
  transition: transform 150ms ease, border-color 150ms ease;
}
.series-card:hover { transform: translateY(-3px); border-color: var(--accent); }
.series-card img {
  width: 100%;
  aspect-ratio: 1 / 1.8;
  object-fit: cover;
  border-radius: 10px;
  background: #0d1224;
  display: block;
}
.series-label { text-align: center; font-weight: 600; padding: 2px 4px 6px; }
.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 22px;
}
#connected-illustration .card-grid {
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
}
figure { margin: 0; display: flex; flex-direction: column; gap: 8px; }
figure a { display: block; }
figure img {
  width: 100%;
  height: auto;
  display: block;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--panel);
  transition: transform 150ms ease, border-color 150ms ease;
}
figure a:hover img { transform: translateY(-2px); border-color: var(--accent); }
figcaption { text-align: center; font-size: 0.92rem; color: var(--muted); font-variant-numeric: tabular-nums; }
@media (max-width: 600px) {
  main { padding: 22px 14px 48px; }
  .series-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 14px; }
  .card-grid { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 14px; }
  #connected-illustration .card-grid { grid-template-columns: 1fr; }
}
`;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function encodePathSegments(relativePath: string): string {
  return relativePath
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export function joinRelativePath(...parts: string[]): string {
  const segments = parts
    .flatMap((part) => part.split("/"))
    .filter((segment) => segment.length > 0);
  return segments.join("/");
}

export function fileUrlFor(rootRelativeFile: string): string {
  return `/files/${encodePathSegments(rootRelativeFile)}`;
}

export function seriesPageUrl(relativePath: string): string {
  return `/series?path=${encodeURIComponent(relativePath)}`;
}

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>${VIEWER_CSS}</style>
</head>
<body>
${body}
</body>
</html>
`;
}

export function renderLandingPage(seriesList: SeriesRecord[]): string {
  const cards = seriesList
    .map((series) => {
      const coverUrl = series.coverRelativeFile
        ? fileUrlFor(series.coverRelativeFile)
        : "/placeholder.svg";
      const name = escapeHtml(series.name);
      const href = escapeHtml(seriesPageUrl(series.relativePath));
      return `    <a class="series-card" href="${href}">
      <img src="${escapeHtml(coverUrl)}" alt="${name} cover" loading="lazy">
      <span class="series-label">${name}</span>
    </a>`;
    })
    .join("\n");

  return layout(
    "PTCG Set Viewer",
    `<main>
  <header>
    <h1>Pokémon TCG Sets</h1>
  </header>
  <div class="series-grid">
${cards}
  </div>
</main>`,
  );
}

function renderItem(series: SeriesRecord, item: IndexItem): string {
  const rootRelative = joinRelativePath(series.relativePath, item.file);
  const url = escapeHtml(fileUrlFor(rootRelative));
  const label = escapeHtml(item.label);
  return `      <figure>
        <a href="${url}" target="_blank" rel="noopener noreferrer">
          <img src="${url}" alt="${label}" loading="lazy">
        </a>
        <figcaption>${label}</figcaption>
      </figure>`;
}

function isExactEnergyFile(file: string): boolean {
  const baseName = file.split("/").pop() ?? file;
  const stem = baseName.replace(/\.[^.]+$/, "");
  return ENERGY_CODE_SET.has(stem);
}

export function renderSeriesPage(series: SeriesRecord): string {
  const sections = series.index.sections
    .map((section) => {
      const sortedItems = [...section.items].sort((a, b) => {
        const aIsEnergy = isExactEnergyFile(a.file);
        const bIsEnergy = isExactEnergyFile(b.file);
        if (aIsEnergy !== bIsEnergy) return aIsEnergy ? 1 : -1;
        return 0;
      });
      const items = `    <div class="card-grid">\n${sortedItems
        .map((item) => renderItem(series, item))
        .join("\n")}\n    </div>`;
      return `  <section id="${escapeHtml(section.id)}">
    <h2>${escapeHtml(section.title)}</h2>
${items}
  </section>`;
    })
    .join("\n");

  return layout(
    `${series.name} — PTCG Set Viewer`,
    `<main>
  <a class="back" href="/">← All series</a>
  <header>
    <h1>${escapeHtml(series.name)}</h1>
  </header>
${sections}
</main>`,
  );
}
