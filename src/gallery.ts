/** gallery.yaml: the showcase releases in the atlas, with optional extra tags. */
import { existsSync, readFileSync } from "node:fs";
import yaml from "js-yaml";

export interface Entry { repo: string; release: string; tags?: string[] }
export interface Gallery { fixtures?: boolean; entries?: Entry[] }

export const readGallery = (file = "gallery.yaml"): Gallery =>
  existsSync(file) ? ((yaml.load(readFileSync(file, "utf8")) ?? {}) as Gallery) : {};

/** Bundle id of an entry: <owner>-<repo>-<release>. */
export const entryId = (e: Entry) => `${e.repo.replace("/", "-")}-${e.release}`;

/** Extra tags by bundle id. Read at build time, so changing them needs no refetch. */
export const galleryTags = (g = readGallery()): Record<string, string[]> =>
  Object.fromEntries((g.entries ?? []).map((e) => [entryId(e), (e.tags ?? []).map(String)]));

/** Topics first, then the gallery's tags; duplicates (ignoring case) dropped. */
export function mergeTags(topics: string[], tags: string[] = []): string[] {
  const seen = new Set<string>();
  return [...topics, ...tags].map((t) => t.trim()).filter((t) => {
    const k = t.toLowerCase();
    if (!t || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** The atlas badge (shields.io, in the accent colour). */
export const BADGE = "https://img.shields.io/badge/view_in-argunauts--atlas-3e8eaf";

/** Markdown for a CAA repository's README: the atlas badge, linking to the CAA's page. */
export const badgeMarkdown = (page: string) => `[![View in argunauts-atlas](${BADGE})](${page})`;
