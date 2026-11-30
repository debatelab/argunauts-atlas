/**
 * Argdown → <argdown-map> HTML and SVG, with @argdown/node's own export
 * (export-dot → export-svg → export-web-component). Two additions:
 * - `map-sections`: the map's groups come from main.argdown without the
 *   reconstructions (arguments/*.argdown), i.e. from the map as the mapper
 *   wrote it. Argdown moves an argument into whichever heading is current
 *   where its premise-conclusion structure is read, so with the reconstructions
 *   included after map.argdown every reconstructed argument would land in the
 *   map's last section (argunauts-starter#16).
 * - `status`: CSS classes on the SVG's groups of arguments and edges whose
 *   checks fail, so the map keeps the Argdown file's own colours and the page
 *   styles failed checks on top (see styles.css).
 */
import { readFileSync } from "node:fs";
import { argdown, IncludePlugin } from "@argdown/node";
import type { Verdicts } from "./schema.ts";

/** Process of @argdown/node's `export-web-component`, without saving, with `map-sections` after `build-model` and `status` after `export-svg`. */
const PROCESS = [
  "load-file", "parse-input", "build-model", "map-sections", "build-map", "transform-closed-groups",
  "colorize", "export-dot", "export-svg", "status", "highlight-source", "export-web-component",
];

/** An argument node fails if one of its checks fails. */
function argumentFails(v: Verdicts, title: string): boolean {
  const a = v.arguments[title];
  return !!a && [a.validity, a.relevance, a.relations].includes("fail");
}

// Purple → pink → purple, three times across the node (reflected over a sixth of its box).
const FAIL_GRADIENT = `<defs><linearGradient id="status-fail-gradient" x1="0" y1="0" x2="0.1667" y2="0.1667" spreadMethod="reflect">`
  + `<stop offset="0" stop-color="#6a5acd"/><stop offset="1" stop-color="#ff4fa3"/></linearGradient></defs>`;

const unescape = (s: string) => s.replace(/&#45;/g, "-").replace(/&gt;/g, ">");

argdown.addPlugin({
  name: "VerdictStatusPlugin",
  run(request: any, response: any) {
    const v: Verdicts | undefined = request.verdicts;
    if (!v || !response.map || !response.svg) return;
    const nodes = new Set<string>(); // Graphviz ids of argument nodes with a failing check
    const walk = (ns: any[]): void => ns.forEach((n) => {
      if (n.children) walk(n.children);
      if (n.type === "argument-map-node" && argumentFails(v, n.title)) nodes.add(n.id);
    });
    walk(response.map.nodes);
    const edges = new Set<string>(); // "from->to" of edges whose grounding check fails
    for (const e of response.map.edges ?? []) {
      const hit = v.edges.find((x) => x.from === e.from?.title && x.to === e.to?.title && x.kind === e.relationType);
      if (hit?.grounded === "fail") edges.add(`${e.from.id}->${e.to.id}`);
    }
    // The gradient the dotted border of failing arguments is painted with (styles.css).
    if (nodes.size) response.svg = response.svg.replace(/<svg\b[^>]*>/, (m: string) => `${m}\n${FAIL_GRADIENT}`);
    response.svg = response.svg.replace(
      /<g id="((?:node|edge)\d+)" class="(node|edge)">(\s*<title>)([^<]*)<\/title>/g,
      (m: string, id: string, kind: string, pre: string, title: string) => {
        const c = kind === "node" ? nodes.has(title) && "status-fail" : edges.has(unescape(title)) && "status-ungrounded";
        return c ? `<g id="${id}" class="${kind} ${c}">${pre}${title}</title>` : m;
      },
    );
  },
} as any, "status");

/** An @include of a reconstruction: a line `@include(arguments/….argdown)`. */
const RECONSTRUCTION_INCLUDE = /^[ \t]*@include\((?:\.\/)?arguments\/[^)]*\)[ \t]*$/gm;

// `load-map-only`: like `load-file`, but drops the reconstruction includes before resolving the others.
argdown.addPlugin({
  name: "LoadMapOnlyPlugin",
  run(request: any) {
    request.input = readFileSync(request.inputPath, "utf8").replace(RECONSTRUCTION_INCLUDE, "");
  },
} as any, "load-map-only");
argdown.addPlugin(new IncludePlugin(), "load-map-only");

/** The model of `file` without its reconstructions; memoized per file. */
const mapOnlyMemo = new Map<string, Promise<any>>();
function mapOnly(file: string): Promise<any> {
  if (!mapOnlyMemo.has(file)) {
    mapOnlyMemo.set(file, argdown.runAsync({ inputPath: file, process: ["load-map-only", "parse-input", "build-model"], logLevel: "error" } as any));
  }
  return mapOnlyMemo.get(file)!;
}

// `map-sections`: every argument and statement gets the section it has in the map-only model, or none.
// The section objects themselves are reused, so their ids, nesting and data ({isGroup}, {isClosed}, tags) carry over.
argdown.addPlugin({
  name: "MapSectionsPlugin",
  run(request: any, response: any) {
    const m = request.mapOnly;
    if (!m) return;
    response.sections = m.sections ?? [];
    for (const a of Object.values<any>(response.arguments ?? {})) a.section = m.arguments?.[a.title]?.section ?? null;
    for (const s of Object.values<any>(response.statements ?? {})) s.section = m.statements?.[s.title]?.section ?? null;
  },
} as any, "map-sections");

/** Argdown's map of `file` (nodes nested in their groups), without rendering it. */
export async function buildMap(file: string): Promise<any> {
  const PRE = PROCESS.slice(0, PROCESS.indexOf("build-map") + 1);
  const response: any = await argdown.runAsync({ inputPath: file, process: PRE, logLevel: "error", mapOnly: await mapOnly(file) } as any);
  return response.map;
}

export interface Rendered { html: string; svg: string }

const memo = new Map<string, Promise<Rendered>>();

/** Renders one Argdown file (following @include); memoized per file and view. */
export function render(file: string, verdicts: Verdicts, view: "map" | "source"): Promise<Rendered> {
  const key = `${file}\0${view}`;
  if (!memo.has(key)) memo.set(key, run(file, verdicts, view));
  return memo.get(key)!;
}

async function run(file: string, verdicts: Verdicts, view: "map" | "source"): Promise<Rendered> {
  const response: any = await argdown.runAsync({
    inputPath: file,
    process: PROCESS,
    logLevel: "error",
    mapOnly: await mapOnly(file),
    verdicts,
    webComponent: {
      initialView: view,
      addWebComponentScript: false,
      addGlobalStyles: false,
      addWebComponentPolyfill: false,
      withoutLogo: true,
      withoutMaximize: false,
    },
  } as any);
  if (response.exceptions?.length) throw new Error(`${file}: ${response.exceptions[0].message}`);
  return { html: response.webComponent ?? "", svg: response.svg ?? "" };
}
