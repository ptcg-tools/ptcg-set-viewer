import { parseArgs } from "node:util";
import type { CliOptions } from "./types.ts";

export const DEFAULT_HOST = "127.0.0.1";
export const DEFAULT_PORT = 3000;

export const USAGE = `Usage:
  ptcg-set-viewer <folder> --index-only
  ptcg-set-viewer <folder> [--host <host>] [--port <port>]`;

function parsePort(raw: string): number {
  if (!/^\d+$/.test(raw)) {
    throw new Error(`Invalid port: ${raw}`);
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port: ${raw}`);
  }
  return port;
}

export function parseCliArgs(argv: string[]): CliOptions {
  const { values, positionals } = parseArgs({
    args: argv,
    options: {
      "index-only": { type: "boolean", default: false },
      host: { type: "string" },
      port: { type: "string" },
    },
    allowPositionals: true,
    strict: true,
  });

  const folder = positionals[0];
  if (!folder) {
    throw new Error("Missing required <folder> argument");
  }
  if (positionals.length > 1) {
    throw new Error(`Unexpected extra argument: ${positionals[1]}`);
  }

  const host = values.host ?? DEFAULT_HOST;
  if (host.trim() === "") {
    throw new Error("Invalid host: host cannot be empty");
  }

  const port = values.port === undefined ? DEFAULT_PORT : parsePort(values.port);

  if (values["index-only"]) {
    return { mode: "index-only", folder };
  }

  return { mode: "serve", folder, host, port };
}
