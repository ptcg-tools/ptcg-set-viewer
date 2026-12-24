export const ENERGY_CODES = [
  "GRA",
  "FIR",
  "WAT",
  "LIG",
  "PSY",
  "FIG",
  "DAR",
  "MET",
] as const;

export const CONNECTED_DIR = "connected-illustration";
export const COVER_FILE = "_cover.webp";
export const VIEWER_INDEX_FILE = "viewer-index.json";

export const MAIN_IMAGE_REGEX = new RegExp(
  `^[A-Za-z0-9]{2,6}-(\\d{3}|${ENERGY_CODES.join("|")})\\.webp$`,
);

export const CONNECTED_IMAGE_REGEX = /^\d{3}(_\d{3})+\.webp$/;

export type IndexItem = {
  file: string;
  label: string;
};

export type IndexSection = {
  id: string;
  title: string;
  items: IndexItem[];
};

export type ViewerIndex = {
  version: 1;
  generatedAt: string;
  cover: string | null;
  sections: IndexSection[];
};

export type SeriesRecord = {
  name: string;
  relativePath: string;
  directory: string;
  index: ViewerIndex;
  coverRelativeFile: string | null;
};

export type CliOptions =
  | { mode: "index-only"; folder: string }
  | { mode: "serve"; folder: string; host: string; port: number };
