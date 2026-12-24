import { afterEach, describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import { mkdir, mkdtemp, readFile, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { writeViewerIndex } from "../src/indexer.ts";
import { discoverSeries, startViewerServer } from "../src/server.ts";

const tempDirs: string[] = [];
const servers: Server[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "ptcg-viewer-server-"));
  tempDirs.push(dir);
  return dir;
}

async function touch(dir: string, name: string, content = "stub"): Promise<void> {
  await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
  await writeFile(path.join(dir, name), content);
}

async function makeSeries(
  dir: string,
  options: { cover?: boolean; connected?: boolean } = {},
): Promise<void> {
  await mkdir(dir, { recursive: true });
  await touch(dir, "M4-001.webp", "card-one");
  await touch(dir, "M4-002.webp", "card-two");
  if (options.cover) await touch(dir, "_cover.webp", "cover");
  if (options.connected) {
    await touch(dir, "connected-illustration/086_087_114.webp", "connected");
  }
  await writeViewerIndex(dir, new Date("2026-12-24T00:00:00.000Z"));
}

async function startServer(rootFolder: string): Promise<string> {
  const series = await discoverSeries(rootFolder);
  const started = await startViewerServer(rootFolder, series, "127.0.0.1", 0);
  servers.push(started.server);
  return `http://127.0.0.1:${started.port}`;
}

afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("discoverSeries", () => {
  test("discovers nested series and the root itself, sorted naturally", async () => {
    const parent = await makeTempDir();
    const root = path.join(parent, "Root");
    await makeSeries(root);
    await makeSeries(path.join(root, "B Series"), { cover: true });
    await makeSeries(path.join(root, "A Series"), { connected: true });
    await makeSeries(path.join(root, "Z Series", "Inner"), { cover: true });

    const series = await discoverSeries(root);

    expect(series.map((item) => item.relativePath)).toEqual([
      "A Series",
      "B Series",
      "Z Series/Inner",
      "",
    ]);
    expect(series.map((item) => item.name)).toEqual([
      "A Series",
      "B Series",
      "Inner",
      "Root",
    ]);
    expect(series[0]!.coverRelativeFile).toBeNull();
    expect(series[1]!.coverRelativeFile).toBe("B Series/_cover.webp");
    expect(series[2]!.coverRelativeFile).toBe("Z Series/Inner/_cover.webp");
    expect(series[2]!.index.sections.map((section) => section.id)).toEqual(["cards"]);
    expect(series[3]!.coverRelativeFile).toBeNull();
  });

  test("uses null cover when the indexed cover file is missing", async () => {
    const root = await makeTempDir();
    const seriesDir = path.join(root, "M4 Ninja Spinner");
    await makeSeries(seriesDir, { cover: true });
    await unlink(path.join(seriesDir, "_cover.webp"));

    const series = await discoverSeries(root);

    expect(series).toHaveLength(1);
    expect(series[0]!.coverRelativeFile).toBeNull();
  });

  test("fails fast when no series folders are found", async () => {
    const root = await makeTempDir();
    await touch(root, "readme.txt");

    await expect(discoverSeries(root)).rejects.toThrow(/No series folders found/);
  });

  test("fails fast with the offending path for a malformed index", async () => {
    const root = await makeTempDir();
    const seriesDir = path.join(root, "Broken");
    await mkdir(seriesDir);
    await writeFile(path.join(seriesDir, "viewer-index.json"), "{ not json");

    await expect(discoverSeries(root)).rejects.toThrow(/Broken[\\/]viewer-index\.json/);
  });
});

describe("viewer server", () => {
  test("landing page lists series with covers, placeholder fallback, and escaped names", async () => {
    const root = await makeTempDir();
    const coverName = "M4 Cover & <Ninja>";
    await makeSeries(path.join(root, coverName), { cover: true });
    await makeSeries(path.join(root, "No Cover Series"));

    const base = await startServer(root);
    const res = await fetch(`${base}/`);
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(html).toContain("No Cover Series");
    expect(html).toContain("M4 Cover &amp; &lt;Ninja&gt;");
    expect(html).not.toContain("<Ninja>");
    expect(html).toContain(
      `/files/M4%20Cover%20%26%20%3CNinja%3E/_cover.webp`,
    );
    expect(html).toContain(`/placeholder.svg`);
    expect(html).toContain(
      `/series?path=M4%20Cover%20%26%20%3CNinja%3E`,
    );
    expect(html).toContain(`/series?path=No%20Cover%20Series`);
  });

  test("renders the root itself as a series on the landing page", async () => {
    const root = await makeTempDir();
    await makeSeries(root, { cover: true });

    const base = await startServer(root);
    const html = await (await fetch(`${base}/`)).text();

    expect(html).toContain(`/series?path=`);
    expect(html).toContain(path.basename(root));
  });

  test("series page renders sections, labels, lazy images, and full-size links", async () => {
    const root = await makeTempDir();
    const seriesDir = path.join(root, "M4 Ninja Spinner");
    await makeSeries(seriesDir, { connected: true, cover: true });

    const base = await startServer(root);
    const res = await fetch(`${base}/series?path=${encodeURIComponent("M4 Ninja Spinner")}`);
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(html).toContain("M4 Ninja Spinner");
    expect(html).toContain("Cards");
    expect(html).toContain("Connected Illustration");
    expect(html).toContain("M4-001");
    expect(html).toContain("M4-002");
    expect(html).toContain("086 / 087 / 114");
    expect(html).toContain(`/files/M4%20Ninja%20Spinner/M4-001.webp`);
    expect(html).toContain(
      `/files/M4%20Ninja%20Spinner/connected-illustration/086_087_114.webp`,
    );
    expect(html).toContain(`loading="lazy"`);
    expect(html).toContain(`target="_blank"`);
    expect(html).toContain(`href="/"`);
  });

  test("series page sorts exact ENERGY_CODE_SET filenames to the end", async () => {
    const root = await makeTempDir();
    const seriesDir = path.join(root, "SWSH Set");
    await mkdir(seriesDir, { recursive: true });
    await touch(seriesDir, "DAR.webp", "dark");
    await touch(seriesDir, "PSY.webp", "psychic");
    await touch(seriesDir, "SWSH-001.webp", "one");
    await touch(seriesDir, "SWSH-PSY.webp", "prefixed-energy");
    await touch(seriesDir, "SWSH-002.webp", "two");
    await writeFile(
      path.join(seriesDir, "viewer-index.json"),
      JSON.stringify({
        version: 1,
        generatedAt: "2026-12-24T00:00:00.000Z",
        cover: null,
        sections: [
          {
            id: "cards",
            title: "Cards",
            items: [
              { file: "DAR.webp", label: "DAR" },
              { file: "PSY.webp", label: "PSY" },
              { file: "SWSH-001.webp", label: "SWSH-001" },
              { file: "SWSH-PSY.webp", label: "SWSH-PSY" },
              { file: "SWSH-002.webp", label: "SWSH-002" },
            ],
          },
        ],
      }),
    );

    const base = await startServer(root);
    const res = await fetch(`${base}/series?path=${encodeURIComponent("SWSH Set")}`);
    const html = await res.text();
    const labels = [...html.matchAll(/<figcaption>([^<]+)<\/figcaption>/g)].map((m) => m[1]);

    expect(res.status).toBe(200);
    expect(labels).toEqual(["SWSH-001", "SWSH-PSY", "SWSH-002", "DAR", "PSY"]);
  });

  test("returns 404 for an unknown series page", async () => {
    const root = await makeTempDir();
    await makeSeries(root);
    const base = await startServer(root);

    const res = await fetch(`${base}/series?path=Missing`);
    expect(res.status).toBe(404);
  });

  test("serves static images, HEAD, placeholder SVG, 404, and 405", async () => {
    const root = await makeTempDir();
    const seriesDir = path.join(root, "M4 Ninja Spinner");
    await makeSeries(seriesDir);
    await touch(seriesDir, "download-index.json", "[]");

    const base = await startServer(root);

    const imageRes = await fetch(`${base}/files/M4%20Ninja%20Spinner/M4-001.webp`);
    expect(imageRes.status).toBe(200);
    expect(imageRes.headers.get("content-type")).toBe("image/webp");
    expect(await imageRes.text()).toBe("card-one");

    const headRes = await fetch(`${base}/files/M4%20Ninja%20Spinner/M4-001.webp`, {
      method: "HEAD",
    });
    expect(headRes.status).toBe(200);
    expect(await headRes.text()).toBe("");

    const svgRes = await fetch(`${base}/placeholder.svg`);
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers.get("content-type")).toContain("image/svg+xml");
    expect(await svgRes.text()).toContain("<svg");

    expect((await fetch(`${base}/unknown`)).status).toBe(404);
    expect(
      (await fetch(`${base}/files/M4%20Ninja%20Spinner/download-index.json`)).status,
    ).toBe(404);
    expect(
      (await fetch(`${base}/files/M4%20Ninja%20Spinner/viewer-index.json`)).status,
    ).toBe(404);

    const postRes = await fetch(`${base}/`, { method: "POST" });
    expect(postRes.status).toBe(405);
    expect(postRes.headers.get("allow")).toBe("GET, HEAD");
  });

  test("rejects path traversal and symlink escapes", async () => {
    const root = await makeTempDir();
    await makeSeries(path.join(root, "Series"));
    const secret = path.join(root, "..", `secret-${path.basename(root)}.txt`);
    await writeFile(secret, "TOP-SECRET");
    try {
      await symlink(secret, path.join(root, "Series", "escape.webp"));

      const base = await startServer(root);

      for (const url of [
        `${base}/files/Series/..%2F..%2F${encodeURIComponent(path.basename(secret))}`,
        `${base}/files/%2e%2e/${encodeURIComponent(path.basename(secret))}`,
        `${base}/files/Series/escape.webp`,
      ]) {
        const res = await fetch(url);
        expect([400, 403, 404]).toContain(res.status);
        const body = await res.text();
        expect(body).not.toContain("TOP-SECRET");
      }
    } finally {
      await rm(secret, { force: true });
    }
  });
});
