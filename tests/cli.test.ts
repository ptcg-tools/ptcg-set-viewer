import { describe, expect, test } from "bun:test";
import { parseCliArgs } from "../src/cli.ts";

describe("parseCliArgs", () => {
  test("defaults to serve mode on localhost:3000", () => {
    expect(parseCliArgs(["M4 Ninja Spinner"])).toEqual({
      mode: "serve",
      folder: "M4 Ninja Spinner",
      host: "127.0.0.1",
      port: 3000,
    });
  });

  test("supports --index-only", () => {
    expect(parseCliArgs(["M4 Ninja Spinner", "--index-only"])).toEqual({
      mode: "index-only",
      folder: "M4 Ninja Spinner",
    });
  });

  test("supports --host and --port", () => {
    expect(parseCliArgs(["cards", "--host", "0.0.0.0", "--port", "8080"])).toEqual({
      mode: "serve",
      folder: "cards",
      host: "0.0.0.0",
      port: 8080,
    });
  });

  test.each(["0", "65536", "abc", ""])("rejects invalid port %p", (port) => {
    expect(() => parseCliArgs(["cards", "--port", port])).toThrow(/port/i);
  });

  test("validates port even with --index-only", () => {
    expect(() => parseCliArgs(["cards", "--index-only", "--port", "abc"])).toThrow(/port/i);
  });

  test("rejects missing and extra positional arguments", () => {
    expect(() => parseCliArgs([])).toThrow(/folder/i);
    expect(() => parseCliArgs(["a", "b"])).toThrow(/argument/i);
  });

  test("rejects unknown flags", () => {
    expect(() => parseCliArgs(["cards", "--wat"])).toThrow();
  });
});
