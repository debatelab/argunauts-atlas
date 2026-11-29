/** Unpacked bundles in .cache/bundles/<id>/ (written by scripts/fetch.ts), parsed and checked. */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { galleryTags, mergeTags } from "./gallery.ts";
import { Annotations, Manifest, SCHEMA, Verdicts } from "./schema.ts";

export const CACHE = ".cache/bundles";

/**
 * Verdicts as the gallery shows them: a relations check Z3 could not decide is
 * "undecided", not "fail" (see undecidedRelations).
 */
type ArgumentVerdict = Verdicts["arguments"][string];
export type GalleryVerdicts = Omit<Verdicts, "arguments"> & {
  arguments: Record<string, Omit<ArgumentVerdict, "relations"> & { relations: ArgumentVerdict["relations"] | "undecided" }>;
};

export interface Bundle {
  id: string; // <owner>-<repo>-<release>
  dir: string;
  fake: boolean;
  manifest: Manifest;
  tags: string[]; // manifest topics, then the tags of its gallery.yaml entry
  verdicts: GalleryVerdicts;
  annotations: Record<string, Annotations>; // by doc name
  arguments: string[]; // argument slugs (file names in reconstructions/arguments/)
  rfcs: string[]; // first headings of process/rfcs/*.md
  variant: string; // variant hash
  failing: boolean;
}

const read = (dir: string, file: string) => JSON.parse(readFileSync(join(dir, file), "utf8"));
const names = (dir: string, ext: string) =>
  existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).sort().map((f) => f.slice(0, -ext.length)) : [];

/**
 * Stopgap for a template export bug: verdicts.json records a declared relation
 * that Z3 could not decide (warning `formalization.relation-unknown` in
 * checks/validate.json, e.g. a constant declared only in the other argument's
 * file) as "fail". Such a relations verdict becomes "undecided" when every
 * relation warning or error for the argument is relation-unknown.
 */
export function undecidedRelations(dir: string, v: Verdicts): GalleryVerdicts {
  const file = join(dir, "checks/validate.json");
  if (!existsSync(file)) return v;
  const results: { id: string; severity: string; message?: string }[] = JSON.parse(readFileSync(file, "utf8")).results ?? [];
  const relationIssues = (title: string) => results.filter((r) =>
    r.id.startsWith("formalization.relation") && r.severity !== "info" && r.message?.startsWith(`<${title}>`));
  return {
    ...v,
    arguments: Object.fromEntries(Object.entries(v.arguments).map(([title, a]) => {
      const issues = a.relations === "fail" ? relationIssues(title) : [];
      const undecided = issues.length > 0 && issues.every((r) => r.id === "formalization.relation-unknown");
      return [title, undecided ? { ...a, relations: "undecided" as const } : a];
    })),
  };
}

/** Corpora with the same content hashes form a variant group (RFC 0015 Terms). */
export function variantHash(m: Manifest): string {
  const joined = m.corpus.map((c) => c.sha256).sort().join("\n");
  return createHash("sha256").update(joined).digest("hex").slice(0, 12);
}

/** Loads one bundle; null (with a warning) if it is unsupported, malformed or ineligible (RFC 0015 §6.4). */
export function loadBundle(dir: string, id: string, extraTags: string[] = []): Bundle | null {
  try {
    const raw = read(dir, "manifest.json");
    if (raw.schema !== SCHEMA) throw new Error(`unsupported bundle schema ${raw.schema}`);
    const manifest = Manifest.parse(raw);
    if (manifest.corpus.some((c) => !c.citation.trim())) throw new Error("corpus file without citation");
    if (manifest.runs.runs === 0) throw new Error("no run stats");
    const docs = names(join(dir, "annotations"), ".json");
    return {
      id, dir, manifest,
      tags: mergeTags(manifest.topics, extraTags),
      fake: existsSync(join(dir, "..", `${id}.fake`)),
      verdicts: undecidedRelations(dir, Verdicts.parse(read(dir, "checks/verdicts.json"))),
      annotations: Object.fromEntries(docs.map((d) => [d, Annotations.parse(read(dir, `annotations/${d}.json`))])),
      arguments: names(join(dir, "reconstructions/arguments"), ".argdown"),
      rfcs: names(join(dir, "process/rfcs"), ".md").map((f) =>
        /^#\s+(.+)$/m.exec(readFileSync(join(dir, "process/rfcs", `${f}.md`), "utf8"))?.[1] ?? f),
      variant: variantHash(manifest),
      failing: !manifest.checks.all_validate,
    };
  } catch (e) {
    console.warn(`gallery: skipping ${id}: ${(e as Error).message}`);
    return null;
  }
}

let cache: Bundle[] | undefined;

/** All loadable bundles, sorted by title. */
export function loadBundles(root = CACHE): Bundle[] {
  if (cache && root === CACHE) return cache;
  const ids = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  const tags = galleryTags();
  const all = ids.map((id) => loadBundle(join(root, id), id, tags[id])).filter((b): b is Bundle => b !== null)
    .sort((a, b) => a.manifest.title.localeCompare(b.manifest.title));
  if (root === CACHE) cache = all;
  return all;
}

export const bundle = (id: string) => loadBundles().find((b) => b.id === id)!;
export const variants = (b: Bundle) => loadBundles().filter((x) => x.variant === b.variant);

/** Main model of a bundle: the model of its most active role. */
export function mainModel(m: Manifest): string {
  return m.runs.models_by_role["project-manager"]?.[0] ?? Object.values(m.runs.models_by_role)[0]?.[0] ?? "unknown";
}

/**
 * Token totals over all runs. The run logs pass opencode's counts through: `output`
 * excludes `reasoning`, and `input` excludes `cache_read` / `cache_write`.
 */
export function tokenTotals(m: Manifest) {
  const t = (k: string) => m.runs.tokens[k] ?? 0;
  return {
    output: t("output"), reasoning: t("reasoning"), generated: t("output") + t("reasoning"),
    input: t("input"), cache_read: t("cache_read"), cache_write: t("cache_write"),
    prompt: t("input") + t("cache_read") + t("cache_write"),
  };
}

/** Title of the argument in reconstructions/arguments/<slug>.argdown (its first, if several), else the slug. */
export function argumentTitle(b: Bundle, slug: string): string {
  const file = `reconstructions/arguments/${slug}.argdown`;
  return Object.entries(b.verdicts.arguments).find(([, v]) => v.file === file)?.[0] ?? slug;
}

/** Slug of an argument page from a verdict's file (`reconstructions/arguments/<slug>.argdown`). */
export const argumentSlug = (file: string) => file.split("/").pop()!.replace(/\.argdown$/, "");

/** Citation of the corpus file an annotated document annotates. */
export function docCitation(b: Bundle, doc: string): string | undefined {
  const source = b.annotations[doc]?.source;
  return b.manifest.corpus.find((c) => source?.endsWith(c.file))?.citation;
}
