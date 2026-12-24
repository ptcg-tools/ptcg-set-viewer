#!/usr/bin/env node
import { parseCliArgs, USAGE } from "./src/cli.ts";
import { writeViewerIndex } from "./src/indexer.ts";
import { discoverSeries, startViewerServer } from "./src/server.ts";
import { VIEWER_INDEX_FILE, type CliOptions } from "./src/types.ts";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function formatHost(host: string): string {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}

async function main(): Promise<void> {
  let options: CliOptions;
  try {
    options = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`ptcg-set-viewer: ${errorMessage(err)}`);
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  if (options.mode === "index-only") {
    const index = await writeViewerIndex(options.folder);
    const cardCount =
      index.sections.find((section) => section.id === "cards")?.items.length ?? 0;
    const connectedCount =
      index.sections.find((section) => section.id === "connected-illustration")
        ?.items.length ?? 0;
    console.log(
      `Wrote ${VIEWER_INDEX_FILE}: ${cardCount} cards, ${connectedCount} connected illustrations`,
    );
    if (cardCount === 0 && connectedCount === 0) {
      console.warn("Warning: no matching card images found");
    }
    return;
  }

  const series = await discoverSeries(options.folder);
  const started = await startViewerServer(
    options.folder,
    series,
    options.host,
    options.port,
  );
  console.log(
    `Serving ${series.length} series at http://${formatHost(started.host)}:${started.port}/`,
  );
}

main().catch((err: unknown) => {
  console.error(`ptcg-set-viewer: ${errorMessage(err)}`);
  process.exit(1);
});
