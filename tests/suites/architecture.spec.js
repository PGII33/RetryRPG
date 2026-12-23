import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const SRC = new URL("../../src/", import.meta.url);
const files = readdirSync(SRC).filter(name => name.endsWith(".js"));
const sources = Object.fromEntries(files.map(name => [name, readFileSync(new URL(name, SRC), "utf8")]));
const importsOf = name => [...sources[name].matchAll(/from "\.\/([^"]+)"/g)].map(match => match[1]);

const MAX_LINES = 400;
const CATALOG_FILE = "game-data.js";
const isUi = name => /^ui[-.]/.test(name);

function findCycle() {
  const done = new Set();
  const visit = (name, path) => {
    if (path.includes(name)) return [...path.slice(path.indexOf(name)), name];
    if (done.has(name)) return null;
    for (const next of importsOf(name)) {
      const cycle = visit(next, [...path, name]);
      if (cycle) return cycle;
    }
    done.add(name);
    return null;
  };
  for (const name of files) {
    const cycle = visit(name, []);
    if (cycle) return cycle;
  }
  return null;
}

test.describe("Architecture", () => {
  test("internal imports exist and never form a cycle", () => {
    const missing = files.flatMap(name => importsOf(name).filter(target => !sources[target]).map(target => `${name} → ${target}`));
    expect(missing).toEqual([]);
    expect(findCycle()).toBeNull();
  });

  test("game logic never depends on the UI layer nor produces HTML", () => {
    const logic = files.filter(name => !isUi(name));
    expect(logic.flatMap(name => importsOf(name).filter(isUi).map(target => `${name} → ${target}`))).toEqual([]);
    expect(logic.filter(name => /innerHTML|<\/(div|p|span|button|article|li)>/.test(sources[name]))).toEqual([]);
  });

  test("UI templates only use inline styles for computed widths", () => {
    const inline = files.filter(isUi).flatMap(name =>
      [...sources[name].matchAll(/style="([^"]*)"/g)].map(match => `${name} : ${match[1]}`).filter(entry => !/ : width:\$\{/.test(entry))
    );
    expect(inline).toEqual([]);
  });

  test("modules stay small and are encoded without BOM", () => {
    const tooLong = files.filter(name => name !== CATALOG_FILE && sources[name].split("\n").length > MAX_LINES + 1);
    expect(tooLong).toEqual([]);
    expect(files.filter(name => sources[name].startsWith("﻿"))).toEqual([]);
  });

  test("README and AGENTS document every module", () => {
    ["README.md", "AGENTS.md"].forEach(doc => {
      const content = readFileSync(new URL(`../../${doc}`, import.meta.url), "utf8");
      expect(files.filter(name => !content.includes(name)), doc).toEqual([]);
    });
  });
});
