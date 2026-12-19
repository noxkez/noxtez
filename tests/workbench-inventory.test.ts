import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { categories, tools, toolPath } from "../src/lib/catalog";

test("the drop-first workbench does not remove existing direct tool routes", () => {
  const documented = new Set(
    [...readFileSync("TOOL_INVENTORY.md", "utf8").matchAll(/`(\/tools\/[^\s`]+)`/g)].map(match => match[1])
  );
  assert.ok(documented.size >= 1020, "do not trim the existing inventory to fit a new experience");
  const registered = new Set(tools.map(tool => toolPath(tool.id)));
  assert.equal(registered.size, tools.length, "tool routes must be unique");
  assert.ok(categories.length >= 17);
  assert.deepEqual([...documented].filter(route => !registered.has(route)), []);
});
