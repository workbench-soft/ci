import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";

import { differences, tree } from "./ios-phone-files.ts";

let root = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ios-phone-files-"));
  mkdirSync(join(root, "Trips/Letters"), { recursive: true });
  writeFileSync(join(root, "Trips/Letters/list.txt"), "milk");
  writeFileSync(join(root, "note.txt"), "note");
  writeFileSync(join(root, ".DS_Store"), "system");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("reads files in folders and skips hidden ones", () => {
  expect(Object.keys(tree(root)).toSorted()).toEqual(["Trips/Letters/list.txt", "note.txt"]);
});

test("names each missing, extra and changed file", () => {
  const wanted = tree(root);
  expect(differences(wanted, tree(root))).toEqual([]);
  rmSync(join(root, "note.txt"));
  writeFileSync(join(root, "extra.txt"), "extra");
  writeFileSync(join(root, "Trips/Letters/list.txt"), "mild");
  expect(differences(wanted, tree(root))).toEqual([
    "other content: Trips/Letters/list.txt",
    "not expected: extra.txt",
    "missing: note.txt",
  ]);
});

test("files go in before the flows and are compared after them", () => {
  const workflow = readFileSync(".github/workflows/ios-simulator.yml", "utf8");
  const order = ["Install and launch the app", "Put files on the iPhone", "Run the Maestro flows"];
  const places = [...order, "Compare the files on the iPhone"].map((name) =>
    workflow.indexOf(`- name: ${name}\n`),
  );
  expect(places).not.toContain(-1);
  expect(places).toEqual(places.toSorted((a, b) => a - b));
});
