/**
 * The part of the CAA's `work/` that a bundle carries, mapped back to its paths in the
 * repository (RFC 0015 §4.2), as the inner HTML of Starlight's `<FileTree>`.
 */
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { argumentTitle, type Bundle } from "./bundles.ts";

export interface Entry {
  name: string;
  href?: string; // the file in the repository at the release
  note?: { text: string; href?: string }; // a page of the atlas, or a description
  children?: Entry[];
}

/** Files under `dir` with extension `ext`, relative to `dir`, recursively. */
function files(dir: string, ext: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith(ext))
    .map((d) => relative(dir, join(d.parentPath, d.name)));
}

/** Repository paths below `work/` (bundle path → work path), each with an optional note. */
function workFiles(b: Bundle, page: (p: string) => string): [string, Entry["note"]?][] {
  const out: [string, Entry["note"]?][] = [];
  if (existsSync(join(b.dir, "synopsis.md"))) out.push(["synopsis.md"]);
  if (existsSync(join(b.dir, "process/spec.md"))) out.push(["spec.md", { text: "Process", href: page("process/") }]);
  for (const f of files(join(b.dir, "process/rfcs"), ".md")) out.push([`rfcs/${f}`]);
  for (const f of files(join(b.dir, "reconstructions"), ".argdown")) {
    const slug = /^arguments\/(.+)\.argdown$/.exec(f)?.[1];
    if (f === "map.argdown") out.push([`reconstructions/${f}`, { text: "Map", href: page("map/") }]);
    else if (slug && b.arguments.includes(slug))
      out.push([`reconstructions/${f}`, { text: argumentTitle(b, slug), href: page(`arguments/${slug}/`) }]);
    else out.push([`reconstructions/${f}`]);
  }
  for (const doc of Object.keys(b.annotations))
    out.push([`annotations/${doc}.yml`, { text: `Annotation: ${doc}`, href: page(`annotation/${doc}/`) }]);
  return out;
}

const byName = (x: Entry, y: Entry) =>
  Number(!x.children) - Number(!y.children) || x.name.localeCompare(y.name, undefined, { numeric: true });

/** The tree of `work/`: directories first, natural order, `…` for what the bundle leaves out. */
export function workTree(b: Bundle, page: (p: string) => string): Entry {
  const base = `https://github.com/${b.manifest.repo}/blob/${b.manifest.release}/work`;
  const root: Entry = { name: "work", children: [] };
  for (const [path, note] of workFiles(b, page)) {
    const parts = path.split("/");
    let dir = root;
    for (const p of parts.slice(0, -1)) {
      let next = dir.children!.find((c) => c.name === p && c.children);
      if (!next) dir.children!.push(next = { name: p, children: [] });
      dir = next;
    }
    dir.children!.push({ name: parts.at(-1)!, href: `${base}/${path}`, ...(note && { note }) });
  }
  const sort = (e: Entry) => { e.children?.sort(byName).forEach(sort); };
  sort(root);
  root.children!.push({ name: "…" });
  return root;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const link = (text: string, href?: string) => (href ? `<a href="${esc(href)}">${esc(text)}</a>` : esc(text));

/** `<FileTree>` markup: the name first (a link, or plain text with a trailing slash for a directory), then the note. */
export function fileTreeHtml(e: Entry): string {
  const item = (e: Entry): string => {
    const name = e.children ? `${esc(e.name)}/` : link(e.name, e.href);
    const note = e.note ? `<span>${link(e.note.text, e.note.href)}</span>` : "";
    const sub = e.children?.length ? `<ul>${e.children.map(item).join("")}</ul>` : "";
    return `<li>${name}${note}${sub}</li>`;
  };
  return `<ul>${item(e)}</ul>`;
}
