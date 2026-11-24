/**
 * Fills .cache/bundles/<owner>-<repo>-<release>/ from the release assets named
 * in gallery.yaml, or from fixtures/*.tar.gz (`--fixtures`, or `fixtures: true`
 * in gallery.yaml). A failing entry is logged and skipped.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import yaml from "js-yaml";
import * as tar from "tar";
import { CACHE } from "../src/bundles.ts";

interface Gallery { fixtures?: boolean; entries?: { repo: string; release: string }[] }

const gallery = (yaml.load(readFileSync("gallery.yaml", "utf8")) ?? {}) as Gallery;
const fixtures = process.argv.includes("--fixtures") || gallery.fixtures === true;
mkdirSync(CACHE, { recursive: true });

const gh = (...args: string[]) => {
  const r = spawnSync("gh", args, { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr.trim() || r.error?.message);
  return r.stdout.trim();
};

async function unpack(file: string, id: string, fake = false) {
  const dir = join(CACHE, id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  await tar.extract({ file, cwd: dir });
  if (fake) writeFileSync(join(CACHE, `${id}.fake`), "");
  console.log(`fetch: ${id}`);
}

if (fixtures) {
  for (const f of readdirSync("fixtures").filter((f) => f.endsWith(".tar.gz"))) {
    await unpack(join("fixtures", f), `fake-${f.replace(/\.tar\.gz$/, "")}-showcase-1`, true);
  }
}

for (const { repo, release } of fixtures ? [] : gallery.entries ?? []) {
  const id = `${repo.replace("/", "-")}-${release}`;
  if (existsSync(join(CACHE, id, "manifest.json"))) continue; // releases are immutable
  try {
    if (gh("api", `repos/${repo}`, "--jq", ".visibility") !== "public") throw new Error("repository is not public");
    const tmp = mkdtempSync(join(tmpdir(), "gallery-"));
    gh("release", "download", release, "-R", repo, "-p", "showcase.tar.gz", "-D", tmp);
    await unpack(join(tmp, "showcase.tar.gz"), id);
    rmSync(tmp, { recursive: true, force: true });
  } catch (e) {
    console.warn(`fetch: skipping ${repo}@${release}: ${(e as Error).message}`);
  }
}
