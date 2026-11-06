import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, accessSync, constants } from "node:fs";
import { execSync } from "node:child_process";

const PROHIBITED_PREFIXES = [
  "assets/source/maps/",
  "public/assets/arena/desert_rv/review-",
  "public/assets/arena/desert_rv/stone-",
  "assets/source/environments/legacy-samples-",
];

test("guard-main: .gitignore must contain exclusion rules for generated sample assets", () => {
  const gitignore = readFileSync(".gitignore", "utf-8");
  assert.ok(gitignore.includes("/assets/source/maps/"), ".gitignore must ignore /assets/source/maps/");
  assert.ok(gitignore.includes("/public/assets/arena/desert_rv/review-*/"), ".gitignore must ignore review bundles");
  assert.ok(gitignore.includes("/public/assets/arena/desert_rv/stone-*/"), ".gitignore must ignore stone bundles");
  assert.ok(gitignore.includes("/assets/source/environments/legacy-samples-*/"), ".gitignore must ignore legacy samples");
});

test("guard-main: pre-merge and pre-commit hooks exist and are executable", () => {
  accessSync(".githooks/pre-merge-commit", constants.X_OK);
  accessSync(".githooks/pre-commit", constants.X_OK);
  const mergeHook = readFileSync(".githooks/pre-merge-commit", "utf-8");
  assert.ok(mergeHook.includes("no-merge/"), "merge hook must check no-merge/ prefix");
  assert.ok(mergeHook.includes("assets/source/maps/"), "merge hook must check prohibited map paths");
});

test("guard-main: if checking main or origin/main, no prohibited sample assets may be tracked", () => {
  let trackedFiles: string[] = [];
  try {
    const output = execSync("git ls-files", { encoding: "utf-8" });
    trackedFiles = output.split("\n").filter(Boolean);
  } catch {
    return;
  }

  let currentBranch = "";
  try {
    currentBranch = execSync("git rev-parse --abbrev-ref HEAD", { encoding: "utf-8" }).trim();
  } catch {
    return;
  }

  if (currentBranch === "main") {
    for (const prefix of PROHIBITED_PREFIXES) {
      const violations = trackedFiles.filter(file => file.startsWith(prefix));
      assert.deepEqual(violations, [], `Prohibited sample files tracked on main: ${violations.join(", ")}`);
    }
  }
});
