/**
 * Argdown → <argdown-map> HTML and SVG, with @argdown/node's own export
 * (export-dot → export-svg → export-web-component). The only addition is
 * `overlay`: map node and edge colours from the bundle's verdicts.
 */
import { argdown } from "@argdown/node";
import type { Verdicts } from "./schema.ts";

export const COLORS = { pass: "#3a9d5d", fail: "#d1495b", open: "#9aa5b1" };

/** Process of @argdown/node's `export-web-component`, without saving, with `overlay` after `colorize`. */
const PROCESS = [
  "load-file", "parse-input", "build-model", "build-map", "transform-closed-groups",
  "colorize", "overlay", "export-dot", "export-svg", "highlight-source", "export-web-component",
];

argdown.addPlugin({
  name: "VerdictOverlayPlugin",
  run(request: any, response: any) {
    const v: Verdicts | undefined = request.verdicts;
    if (!v || !response.map) return;
    const walk = (nodes: any[]): void => nodes.forEach((n) => {
      if (n.children) walk(n.children);
      if (n.type !== "argument-map-node") return;
      const a = v.arguments[n.title];
      if (!a) n.color = COLORS.open;
      else if ([a.validity, a.relevance, a.relations].includes("fail")) n.color = COLORS.fail;
      else if (a.formalized) n.color = COLORS.pass;
    });
    walk(response.map.nodes);
    for (const e of response.map.edges ?? []) {
      const hit = v.edges.find((x) => x.from === e.from?.title && x.to === e.to?.title && x.kind === e.relationType);
      if (hit?.grounded === "fail") e.color = COLORS.fail;
    }
  },
} as any, "overlay");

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
