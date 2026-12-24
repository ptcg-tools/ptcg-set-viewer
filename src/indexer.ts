import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { VIEWER_INDEX_SCHEMA_VERSION } from "@leesei/ptcg-set-common";
import { naturalCompare } from "./natural-sort.ts";
import {
  CONNECTED_DIR,
  CONNECTED_IMAGE_REGEX,
  COVER_FILE,
  MAIN_IMAGE_REGEX,
  VIEWER_INDEX_FILE,
  type IndexItem,
  type IndexSection,
  type ViewerIndex,
} from "./types.ts";

function isIgnoredName(name: string): boolean {
  return name.startsWith(".") || name.startsWith("_");
}

function labelForMainFile(name: string): string {
  return name.replace(/\.webp$/, "");
}

function labelForConnectedFile(name: string): string {
  return name.replace(/\.webp$/, "").split("_").join(" / ");
}

export async function buildViewerIndex(
  folder: string,
  now: Date = new Date(),
): Promise<ViewerIndex> {
  const entries = await readdir(folder, { withFileTypes: true });

  const mainItems: IndexItem[] = [];
  let hasCover = false;
  let hasConnectedDir = false;

  for (const entry of entries) {
    if (entry.name === COVER_FILE && entry.isFile()) {
      hasCover = true;
    }
    if (entry.name === CONNECTED_DIR && entry.isDirectory()) {
      hasConnectedDir = true;
      continue;
    }
    if (!entry.isFile() || isIgnoredName(entry.name)) continue;
    if (!MAIN_IMAGE_REGEX.test(entry.name)) continue;

    mainItems.push({
      file: entry.name,
      label: labelForMainFile(entry.name),
    });
  }

  mainItems.sort((a, b) => naturalCompare(a.file, b.file));

  const sections: IndexSection[] = [
    {
      id: "cards",
      title: "Cards",
      items: mainItems,
    },
  ];

  if (hasConnectedDir) {
    const connectedEntries = await readdir(path.join(folder, CONNECTED_DIR), {
      withFileTypes: true,
    });
    const connectedItems: IndexItem[] = [];

    for (const entry of connectedEntries) {
      if (!entry.isFile() || isIgnoredName(entry.name)) continue;
      if (!CONNECTED_IMAGE_REGEX.test(entry.name)) continue;

      connectedItems.push({
        file: `${CONNECTED_DIR}/${entry.name}`,
        label: labelForConnectedFile(entry.name),
      });
    }

    connectedItems.sort((a, b) => naturalCompare(a.file, b.file));

    if (connectedItems.length > 0) {
      sections.push({
        id: "connected-illustration",
        title: "Connected Illustration",
        items: connectedItems,
      });
    }
  }

  return {
    version: VIEWER_INDEX_SCHEMA_VERSION,
    generatedAt: now.toISOString(),
    cover: hasCover ? COVER_FILE : null,
    sections,
  };
}

export async function writeViewerIndex(
  folder: string,
  now: Date = new Date(),
): Promise<ViewerIndex> {
  const index = await buildViewerIndex(folder, now);
  await writeFile(
    path.join(folder, VIEWER_INDEX_FILE),
    JSON.stringify(index, null, 2) + "\n",
  );
  return index;
}
