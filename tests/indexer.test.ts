import { afterEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { validateViewerIndex } from "@leesei/ptcg-set-common/validators";
import { buildViewerIndex, writeViewerIndex } from "../src/indexer.ts";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "ptcg-viewer-index-"));
  tempDirs.push(dir);
  return dir;
}

async function touch(dir: string, name: string): Promise<void> {
  await writeFile(path.join(dir, name), "stub");
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("buildViewerIndex", () => {
  test("indexes main cards, connected illustrations, and cover with labels and natural sorting", async () => {
    const dir = await makeTempDir();

    const mainFiles = [
      "M4-010.webp",
      "M4-002.webp",
      "M4-001.webp",
      "M4-WAT.webp",
      "M4-FIR.webp",
      "M4-GRA.webp",
      "M4-LIG.webp",
      "M4-PSY.webp",
      "M4-FIG.webp",
      "M4-DAR.webp",
      "M4-MET.webp",
      "M4-001.png",
      "M4-12.webp",
      "OTHER-x.webp",
      "_cover.webp",
      ".hidden-M4-003.webp",
      "_M4-003.webp",
      "download-report.json",
      "renamer-report.json",
    ];
    await Promise.all(mainFiles.map((file) => touch(dir, file)));

    const connectedDir = path.join(dir, "connected-illustration");
    await mkdir(connectedDir);
    await Promise.all(
      [
        "086_087_114.webp",
        "001_002.webp",
        "003_004_005_006.webp",
        "123.webp",
        "_123_456.webp",
        ".123_456.webp",
        "notes.txt",
      ].map((file) => touch(connectedDir, file)),
    );

    const now = new Date("2026-12-24T00:00:00.000Z");
    const index = await buildViewerIndex(dir, now);

    expect(index.version).toBe(1);
    expect(index.generatedAt).toBe(now.toISOString());
    expect(index.cover).toBe("_cover.webp");
    expect(index.sections).toHaveLength(2);

    const cards = index.sections[0]!;
    expect(cards.id).toBe("cards");
    expect(cards.title).toBe("Cards");
    expect(cards.items.map((item) => item.label)).toEqual([
      "M4-001",
      "M4-002",
      "M4-010",
      "M4-DAR",
      "M4-FIG",
      "M4-FIR",
      "M4-GRA",
      "M4-LIG",
      "M4-MET",
      "M4-PSY",
      "M4-WAT",
    ]);
    expect(cards.items[0]).toEqual({ file: "M4-001.webp", label: "M4-001" });

    const connected = index.sections[1]!;
    expect(connected.id).toBe("connected-illustration");
    expect(connected.title).toBe("Connected Illustration");
    expect(connected.items).toEqual([
      { file: "connected-illustration/001_002.webp", label: "001 / 002" },
      {
        file: "connected-illustration/003_004_005_006.webp",
        label: "003 / 004 / 005 / 006",
      },
      { file: "connected-illustration/086_087_114.webp", label: "086 / 087 / 114" },
    ]);
  });

  test("uses null cover and omits connected section when absent", async () => {
    const dir = await makeTempDir();
    await touch(dir, "M4-001.webp");

    const index = await buildViewerIndex(dir);

    expect(index.cover).toBeNull();
    expect(index.sections).toHaveLength(1);
    expect(index.sections[0]!.id).toBe("cards");
    expect(index.sections[0]!.items).toEqual([{ file: "M4-001.webp", label: "M4-001" }]);
  });

  test("omits an empty connected-illustration folder", async () => {
    const dir = await makeTempDir();
    await touch(dir, "M4-001.webp");
    await mkdir(path.join(dir, "connected-illustration"));
    await touch(path.join(dir, "connected-illustration"), "README.txt");

    const index = await buildViewerIndex(dir);

    expect(index.sections.map((section) => section.id)).toEqual(["cards"]);
  });

  test("writes a valid index with an empty cards section when nothing matches", async () => {
    const dir = await makeTempDir();
    await touch(dir, "README.md");
    await touch(dir, "_cover.webp");

    const index = await buildViewerIndex(dir);

    expect(index.cover).toBe("_cover.webp");
    expect(index.sections).toEqual([{ id: "cards", title: "Cards", items: [] }]);
  });
});

describe("writeViewerIndex", () => {
  test("writes pretty JSON with trailing newline and overwrites existing index", async () => {
    const dir = await makeTempDir();
    await touch(dir, "M4-001.webp");
    await writeFile(path.join(dir, "viewer-index.json"), "old content");

    const now = new Date("2026-12-24T01:02:03.000Z");
    const index = await writeViewerIndex(dir, now);
    const raw = await readFile(path.join(dir, "viewer-index.json"), "utf8");

    const parsed = JSON.parse(raw);
    expect(raw.endsWith("\n")).toBe(true);
    expect(parsed).toEqual(index);
    expect(validateViewerIndex(parsed)).toBe(true);
    expect(raw).toContain('  "version": 1');
    expect(index.generatedAt).toBe(now.toISOString());
  });
});
