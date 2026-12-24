import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFile, readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import {
  formatValidationErrors,
  validateViewerIndex,
} from "@leesei/ptcg-set-common/validators";
import { DEFAULT_HOST, DEFAULT_PORT } from "./cli.ts";
import { naturalCompare } from "./natural-sort.ts";
import {
  VIEWER_INDEX_FILE,
  type SeriesRecord,
} from "./types.ts";
import {
  joinRelativePath,
  PLACEHOLDER_SVG,
  renderLandingPage,
  renderSeriesPage,
} from "./viewer.ts";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isInside(base: string, target: string): boolean {
  const rel = path.relative(base, target);
  return (
    rel.length > 0 &&
    rel !== ".." &&
    !rel.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(rel)
  );
}

async function isFileInside(baseRealPath: string, candidate: string): Promise<boolean> {
  try {
    const real = await realpath(candidate);
    if (!isInside(baseRealPath, real)) return false;
    const info = await stat(real);
    return info.isFile();
  } catch {
    return false;
  }
}

type ResolvedStaticFile = {
  realPath: string;
  rootRelativePath: string;
};

async function resolveStaticFile(
  rootAbs: string,
  rootReal: string,
  decodedRelative: string,
): Promise<ResolvedStaticFile | null> {
  if (decodedRelative.length === 0 || decodedRelative.includes("\0")) {
    return null;
  }
  const candidate = path.resolve(rootAbs, decodedRelative);
  if (!isInside(rootAbs, candidate)) return null;

  let real: string;
  try {
    real = await realpath(candidate);
  } catch {
    return null;
  }
  if (!isInside(rootReal, real)) return null;

  try {
    const info = await stat(real);
    if (!info.isFile()) return null;
    return {
      realPath: real,
      rootRelativePath: path.relative(rootAbs, candidate).split(path.sep).join("/"),
    };
  } catch {
    return null;
  }
}

export async function discoverSeries(rootFolder: string): Promise<SeriesRecord[]> {
  const rootAbs = path.resolve(rootFolder);
  let rootReal: string;
  try {
    rootReal = await realpath(rootAbs);
    if (!(await stat(rootReal)).isDirectory()) {
      throw new Error("not a directory");
    }
  } catch (err) {
    throw new Error(`Cannot read folder ${rootFolder}: ${errorMessage(err)}`);
  }

  const found: SeriesRecord[] = [];

  async function walk(dir: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    const indexEntry = entries.find(
      (entry) => entry.name === VIEWER_INDEX_FILE && entry.isFile(),
    );

    if (indexEntry) {
      const indexPath = path.join(dir, VIEWER_INDEX_FILE);
      let raw: string;
      try {
        raw = await readFile(indexPath, "utf8");
      } catch (err) {
        throw new Error(`Cannot read ${VIEWER_INDEX_FILE} at ${indexPath}: ${errorMessage(err)}`);
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        throw new Error(
          `Invalid ${VIEWER_INDEX_FILE} at ${indexPath}: ${errorMessage(err)}`,
        );
      }
      if (!validateViewerIndex(parsed)) {
        throw new Error(
          `Invalid ${VIEWER_INDEX_FILE} at ${indexPath}: ${formatValidationErrors(validateViewerIndex.errors)}`,
        );
      }
      const index = parsed;

      const relativePath =
        path.relative(rootAbs, dir).split(path.sep).join("/");
      let coverRelativeFile: string | null = null;
      if (index.cover) {
        const coverCandidate = path.resolve(dir, index.cover);
        if (await isFileInside(rootReal, coverCandidate)) {
          coverRelativeFile = path
            .relative(rootAbs, coverCandidate)
            .split(path.sep)
            .join("/");
        }
      }

      found.push({
        name: path.basename(dir),
        relativePath,
        directory: dir,
        index,
        coverRelativeFile,
      });
    }

    const subdirs = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort(naturalCompare);
    for (const subdir of subdirs) {
      await walk(path.join(dir, subdir));
    }
  }

  await walk(rootAbs);

  if (found.length === 0) {
    throw new Error(
      `No series folders found under ${rootFolder}: expected at least one ${VIEWER_INDEX_FILE}`,
    );
  }

  found.sort(
    (a, b) =>
      naturalCompare(a.name, b.name) ||
      naturalCompare(a.relativePath, b.relativePath),
  );
  return found;
}

function contentTypeFor(filePath: string): string {
  switch (path.extname(filePath).toLowerCase()) {
    case ".webp":
      return "image/webp";
    case ".svg":
      return "image/svg+xml";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".json":
      return "application/json; charset=utf-8";
    default:
      return "application/octet-stream";
  }
}

function sendResponse(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  contentType: string | null,
  body?: string | Buffer,
  extraHeaders: Record<string, string> = {},
): void {
  const headers: Record<string, string | number> = { ...extraHeaders };
  if (contentType) headers["Content-Type"] = contentType;
  const payload =
    body === undefined ? undefined : Buffer.isBuffer(body) ? body : Buffer.from(body);
  if (payload) headers["Content-Length"] = payload.byteLength;
  res.writeHead(status, headers);
  if (req.method === "HEAD" || !payload) {
    res.end();
  } else {
    res.end(payload);
  }
}

function sendText(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  body: string,
  extraHeaders: Record<string, string> = {},
): void {
  sendResponse(req, res, status, "text/plain; charset=utf-8", body, extraHeaders);
}

function createHandler(
  rootAbs: string,
  rootReal: string,
  seriesList: SeriesRecord[],
): (req: IncomingMessage, res: ServerResponse) => void {
  const seriesByPath = new Map(
    seriesList.map((series) => [series.relativePath, series]),
  );
  const allowedRootFiles = new Set<string>();
  for (const series of seriesList) {
    if (series.coverRelativeFile) {
      allowedRootFiles.add(series.coverRelativeFile);
    }
    for (const section of series.index.sections) {
      for (const item of section.items) {
        allowedRootFiles.add(joinRelativePath(series.relativePath, item.file));
      }
    }
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== "GET" && req.method !== "HEAD") {
      sendText(req, res, 405, "Method Not Allowed\n", { Allow: "GET, HEAD" });
      return;
    }

    let url: URL;
    try {
      url = new URL(req.url ?? "/", "http://localhost");
    } catch {
      sendText(req, res, 400, "Bad Request\n");
      return;
    }

    if (url.pathname === "/") {
      sendResponse(req, res, 200, "text/html; charset=utf-8", renderLandingPage(seriesList));
      return;
    }

    if (url.pathname === "/placeholder.svg") {
      sendResponse(req, res, 200, "image/svg+xml; charset=utf-8", PLACEHOLDER_SVG);
      return;
    }

    if (url.pathname === "/series") {
      const relativePath = url.searchParams.get("path") ?? "";
      const series = seriesByPath.get(relativePath);
      if (!series) {
        sendText(req, res, 404, "Not Found\n");
        return;
      }
      sendResponse(req, res, 200, "text/html; charset=utf-8", renderSeriesPage(series));
      return;
    }

    if (url.pathname.startsWith("/files/")) {
      const rawRelative = url.pathname.slice("/files/".length);
      let decodedRelative: string;
      try {
        decodedRelative = decodeURIComponent(rawRelative);
      } catch {
        sendText(req, res, 400, "Bad Request\n");
        return;
      }

      const resolved = await resolveStaticFile(rootAbs, rootReal, decodedRelative);
      if (!resolved || !allowedRootFiles.has(resolved.rootRelativePath)) {
        sendText(req, res, 404, "Not Found\n");
        return;
      }

      let data: Buffer;
      try {
        data = await readFile(resolved.realPath);
      } catch {
        sendText(req, res, 404, "Not Found\n");
        return;
      }
      sendResponse(req, res, 200, contentTypeFor(resolved.realPath), data);
      return;
    }

    sendText(req, res, 404, "Not Found\n");
  }

  return (req, res) => {
    handle(req, res).catch((err) => {
      if (!res.headersSent) {
        sendText(req, res, 500, "Internal Server Error\n");
      } else {
        res.destroy();
      }
      console.error(errorMessage(err));
    });
  };
}

export type StartedServer = {
  server: Server;
  host: string;
  port: number;
};

export async function startViewerServer(
  rootFolder: string,
  seriesList: SeriesRecord[],
  host: string = DEFAULT_HOST,
  port: number = DEFAULT_PORT,
): Promise<StartedServer> {
  const rootAbs = path.resolve(rootFolder);
  let rootReal: string;
  try {
    rootReal = await realpath(rootAbs);
  } catch (err) {
    throw new Error(`Cannot read folder ${rootFolder}: ${errorMessage(err)}`);
  }

  const server = createServer(createHandler(rootAbs, rootReal, seriesList));
  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => {
      server.off("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, host);
  });

  const address = server.address();
  const actualPort =
    typeof address === "object" && address !== null ? address.port : port;
  return { server, host, port: actualPort };
}
