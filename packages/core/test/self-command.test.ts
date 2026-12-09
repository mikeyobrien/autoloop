import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  formatSelfCommand,
  parseSelfCommand,
  resolveSelfCommand,
} from "../src/self-command.js";

describe("resolveSelfCommand", () => {
  it("falls back to bare autoloop when argv[1] is absent", () => {
    expect(resolveSelfCommand(["/usr/bin/node"], "/usr/bin/node")).toBe(
      "autoloop",
    );
  });

  it("invokes through the node interpreter for checkout/npm runs (c4a0c7c)", () => {
    const cmd = resolveSelfCommand(
      ["/usr/bin/node", "packages/cli/dist/main.js"],
      "/usr/bin/node",
    );
    expect(parseSelfCommand(cmd)).toEqual([
      "/usr/bin/node",
      resolve("packages/cli/dist/main.js"),
    ]);
  });

  it("handles spaces and apostrophes in node and entry paths", () => {
    const cmd = resolveSelfCommand(
      ["/opt/Node's Runtime/node", "/tmp/my app/main.js"],
      "/opt/Node's Runtime/node",
    );
    expect(parseSelfCommand(cmd)).toEqual([
      "/opt/Node's Runtime/node",
      resolve("/tmp/my app/main.js"),
    ]);
  });

  it("re-invokes single-binary builds bare without virtual bundle argv[1] (4f1f238)", () => {
    const cmd = resolveSelfCommand(
      ["/usr/local/bin/autoloop", "/$bunfs/root/main.js"],
      "/usr/local/bin/autoloop",
    );
    expect(parseSelfCommand(cmd)).toEqual(["/usr/local/bin/autoloop"]);
  });

  it("treats node.exe as a node interpreter", () => {
    const cmd = resolveSelfCommand(
      ["C:/Program Files/node.exe", "/tmp/main.js"],
      "C:/Program Files/node.exe",
    );
    expect(parseSelfCommand(cmd)).toEqual([
      "C:/Program Files/node.exe",
      resolve("/tmp/main.js"),
    ]);
  });
});

describe("parseSelfCommand and formatSelfCommand", () => {
  it("splits quoted node + entrypoint commands with spaces (#63)", () => {
    expect(
      parseSelfCommand(
        "'/opt/Node Runtime/bin/node' '/opt/Auto Loop/bin/autoloop.js'",
      ),
    ).toEqual(["/opt/Node Runtime/bin/node", "/opt/Auto Loop/bin/autoloop.js"]);
  });

  it("supports double quotes and backslash escapes", () => {
    expect(parseSelfCommand('"/opt/my bin/node" /tmp/a\\ b.js')).toEqual([
      "/opt/my bin/node",
      "/tmp/a b.js",
    ]);
  });

  it("rejects empty or whitespace-only commands", () => {
    expect(() => parseSelfCommand("")).toThrow("self command is empty");
    expect(() => parseSelfCommand("   ")).toThrow("self command is empty");
    expect(() => parseSelfCommand("''")).toThrow("self command is empty");
  });

  it("rejects unterminated quotes and trailing escapes", () => {
    expect(() => parseSelfCommand("'unterminated")).toThrow(
      "invalid self command quoting",
    );
    expect(() => parseSelfCommand('"unterminated')).toThrow(
      "invalid self command quoting",
    );
    expect(() => parseSelfCommand("autoloop\\")).toThrow(
      "invalid self command quoting",
    );
  });

  it("round-trips command words through formatSelfCommand", () => {
    const words = ["/opt/Node's Runtime/node", "/opt/Auto Loop/main.js"];
    expect(parseSelfCommand(formatSelfCommand(words))).toEqual(words);
    expect(() => formatSelfCommand([])).toThrow("self command is empty");
    expect(() => formatSelfCommand([""])).toThrow("self command is empty");
  });
});
