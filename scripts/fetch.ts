/**
 * Fills .cache/bundles/<owner>-<repo>-<release>/ from the release assets named
 * in gallery.yaml, or from fixtures/*.tar.gz (`--fixtures`, or `fixtures: true`
 * in gallery.yaml). A failing entry is logged and skipped; bundles no longer
 * listed are removed. Private repositories are skipped unless `--allow-private`
 * (local previews only: the atlas shows public CAAs).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as tar from "tar";
import { CACHE } from "../src/bundles.ts";
import { entryId, readGallery } from "../src/gallery.ts";

const gallery = readGallery();
const fixtures = process.argv.includes("--fixtures") || gallery.fixtures === true;
const allowPrivate = process.argv.includes("--allow-private");
mkdirSync(CACHE, { recursive: true });

const fixtureIds = readdirSync("fixtures").filter((f) => f.endsWith(".tar.gz"))
  .map((f) => [join("fixtures", f), `fake-${f.replace(/\.tar\.gz$/, "")}-showcase-1`] as const);
const wanted = new Set(fixtures ? fixtureIds.map(([, id]) => id) : (gallery.entries ?? []).map(entryId));
for (const f of readdirSync(CACHE)) {
  if (!wanted.has(f.replace(/\.fake$/, ""))) rmSync(join(CACHE, f), { recursive: true, force: true });
}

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

if (fixtures) for (const [file, id] of fixtureIds) await unpack(file, id, true);

for (const entry of fixtures ? [] : gallery.entries ?? []) {
  const { repo, release } = entry;
  const id = entryId(entry);
  if (existsSync(join(CACHE, id, "manifest.json"))) continue; // releases are immutable
  try {
    if (!allowPrivate && gh("api", `repos/${repo}`, "--jq", ".visibility") !== "public") throw new Error("repository is not public");
    const tmp = mkdtempSync(join(tmpdir(), "gallery-"));
    gh("release", "download", release, "-R", repo, "-p", "showcase.tar.gz", "-D", tmp);
    await unpack(join(tmp, "showcase.tar.gz"), id);
    rmSync(tmp, { recursive: true, force: true });
  } catch (e) {
    console.warn(`fetch: skipping ${repo}@${release}: ${(e as Error).message}`);
  }
}
