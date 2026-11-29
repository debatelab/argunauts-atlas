/**
 * Argdown → <argdown-map> HTML and SVG, with @argdown/node's own export
 * (export-dot → export-svg → export-web-component). The only addition is
 * `status`: CSS classes on the SVG's groups of arguments and edges whose checks
 * fail, so the map keeps the Argdown file's own colours and the page styles
 * failed checks on top (see styles.css).
 */
import { argdown } from "@argdown/node";
import type { GalleryVerdicts as Verdicts } from "./bundles.ts";

/** Process of @argdown/node's `export-web-component`, without saving, with `status` after `export-svg`. */
const PROCESS = [
  "load-file", "parse-input", "build-model", "build-map", "transform-closed-groups",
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
