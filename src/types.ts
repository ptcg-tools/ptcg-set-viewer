export {
  MAIN_IMAGE_REGEX,
  VIEWER_INDEX_FILE,
  type IndexItem,
  type IndexSection,
  type ViewerIndex,
} from "@leesei/ptcg-set-common";

import type { ViewerIndex } from "@leesei/ptcg-set-common";

export const CONNECTED_DIR = "connected-illustration";
export const COVER_FILE = "_cover.webp";

export const CONNECTED_IMAGE_REGEX = /^\d{3}(_\d{3})+\.webp$/;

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
