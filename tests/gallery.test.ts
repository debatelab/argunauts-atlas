// Tests run on the fake bundles in fixtures/, unpacked to a temporary directory.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as tar from "tar";
import { describe, expect, it } from "vitest";
import { buildMap, render } from "../src/argdown.ts";
import { loadBundle, loadBundles, undecidedRelations } from "../src/bundles.ts";
import { badgeMarkdown, galleryTags, mergeTags } from "../src/gallery.ts";
import { fileTreeHtml, workTree } from "../src/worktree.ts";

const CACHE = mkdtempSync(join(tmpdir(), "gallery-fixtures-"));
for (const f of readdirSync("fixtures").filter((f) => f.endsWith(".tar.gz"))) {
  const id = `fake-${f.replace(/\.tar\.gz$/, "")}-showcase-1`;
  mkdirSync(join(CACHE, id));
  await tar.extract({ file: join("fixtures", f), cwd: join(CACHE, id) });
  writeFileSync(join(CACHE, `${id}.fake`), "");
}
const bundles = loadBundles(CACHE);
const get = (name: string) => bundles.find((b) => b.id === `fake-${name}-showcase-1`)!;

describe("fake bundles", () => {
  it("all four load and are eligible", () => {
    expect(bundles.map((b) => b.id).sort()).toEqual(
      ["large", "medium", "medium-variant", "small"].map((n) => `fake-${n}-showcase-1`));
    expect(bundles.every((b) => b.fake)).toBe(true);
  });

  it("medium and medium-variant form one variant group", () => {
    expect(get("medium").variant).toBe(get("medium-variant").variant);
    expect(new Set(bundles.map((b) => b.variant)).size).toBe(3);
  });

  it("only medium-variant is failing", () => {
    expect(bundles.filter((b) => b.failing).map((b) => b.id)).toEqual(["fake-medium-variant-showcase-1"]);
  });

  it("an unsupported schema version is skipped", () => {
    const dir = join(mkdtempSync(join(tmpdir(), "gallery-")), "x");
    cpSync(join(CACHE, "fake-small-showcase-1"), dir, { recursive: true });
    const m = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ ...m, schema: 3 }));
    expect(loadBundle(dir, "x")).toBeNull();
  });

  it("a schema 2 bundle loads with relations unknown, and without the stopgap", () => {
    const dir = join(mkdtempSync(join(tmpdir(), "gallery-")), "x");
    cpSync(join(CACHE, "fake-small-showcase-1"), dir, { recursive: true });
    const m = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ ...m, schema: 2 }));
    const v = JSON.parse(readFileSync(join(dir, "checks/verdicts.json"), "utf8"));
    const arg = { file: "f", formalized: true, validity: "pass", relevance: "pass" };
    v.arguments = { U: { ...arg, relations: "unknown" }, F: { ...arg, relations: "fail" } };
    writeFileSync(join(dir, "checks/verdicts.json"), JSON.stringify(v));
    writeFileSync(join(dir, "checks/validate.json"), JSON.stringify({ results: [
      { id: "formalization.relation-unknown", severity: "warning", message: "<F>: (1) -> [X]: …" },
    ] }));
    const b = loadBundle(dir, "x")!;
    expect(b.manifest.schema).toBe(2);
    expect([b.verdicts.arguments.U.relations, b.verdicts.arguments.F.relations]).toEqual(["unknown", "fail"]);
  });
});

describe("tags", () => {
  it("gallery tags are appended to the topics, without duplicates", () => {
    expect(mergeTags(["Ethics", "AI"], ["ai", " policy ", ""])).toEqual(["Ethics", "AI", "policy"]);
    expect(loadBundle(join(CACHE, "fake-small-showcase-1"), "x", ["extra"])!.tags).toEqual(["placeholder", "extra"]);
  });

  it("gallery entries map to bundle ids", () => {
    expect(galleryTags({ entries: [{ repo: "o/r", release: "showcase-1", tags: ["t"] }, { repo: "o/s", release: "showcase-2" }] }))
      .toEqual({ "o-r-showcase-1": ["t"], "o-s-showcase-2": [] });
  });
});

describe("maps", () => {
  it("the large map has a node for every argument", async () => {
    const b = get("large");
    const { svg, html } = await render(`${b.dir}/reconstructions/main.argdown`, b.verdicts, "map");
    expect(html).toContain("<argdown-map");
    for (let i = 1; i <= b.manifest.stats.arguments; i++) expect(svg).toContain(`Argument ${i}<`);
  });

  it("the failing fixture marks its invalid argument and ungrounded edges, in the SVG and the web component", async () => {
    const b = get("medium-variant");
    const { svg, html } = await render(`${b.dir}/reconstructions/main.argdown`, b.verdicts, "map");
    for (const out of [svg, html]) {
      expect(out.match(/class="node status-fail"/g)).toHaveLength(1);
      expect(out.match(/class="edge status-ungrounded"/g)).toHaveLength(2);
    }
    expect(svg.match(/id="status-fail-gradient"/g)).toHaveLength(1);
  });

  it("a passing fixture marks nothing", async () => {
    const b = get("medium");
    const { svg } = await render(`${b.dir}/reconstructions/main.argdown`, b.verdicts, "map");
    expect(svg).not.toContain("status-");
  });

  it("failing verdicts fail the checks that produce them", () => {
    const { checks } = get("medium-variant").manifest.checks;
    expect(Object.keys(checks).filter((c) => checks[c] === "FAILED").sort())
      .toEqual(["alignment validate", "annotation validate", "formalization validate"]);
  });

  it("keeps the Argdown file's own colours", async () => {
    const b = get("medium");
    const { svg } = await render(`${b.dir}/reconstructions/main.argdown`, b.verdicts, "map");
    expect(svg).not.toContain("#9aa5b1"); // the old overlay's grey
  });
});

describe("map sections", () => {
  /** Node title → its group path ("A > A1"), "-" outside all groups. */
  const groups = async (file: string) => {
    const out: Record<string, string> = {};
    const walk = (ns: any[], g?: string): void => ns.forEach((n) =>
      n.children ? walk(n.children, g ? `${g} > ${n.labelTitle}` : n.labelTitle) : (out[n.title] = g ?? "-"));
    walk((await buildMap(file)).nodes);
    return out;
  };

  it("reconstructed arguments keep the section map.argdown gives them", async () => {
    const dir = `${get("large").dir}/reconstructions`;
    const main = await groups(`${dir}/main.argdown`), map = await groups(`${dir}/map.argdown`);
    expect(new Set(Object.values(map)).size).toBe(3);
    for (const [title, g] of Object.entries(map)) expect([title, main[title]]).toEqual([title, g]);
    // Nodes only in reconstructions (their premises) are in no section.
    for (const title of Object.keys(main).filter((t) => !(t in map))) expect(main[title]).toBe("-");
  });

  it("keeps nested sections apart", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gallery-"));
    mkdirSync(join(dir, "arguments"));
    writeFileSync(join(dir, "map.argdown"),
      "# A\n\n<a1>: x.\n  +> [c]: c.\n\n## A1\n\n<a2>: y.\n  -> [c]\n\n# B\n\n<b1>: z.\n  +> [d]: d.\n");
    writeFileSync(join(dir, "arguments/a2.argdown"), "<a2>\n\n(1) q\n----\n(2) [r]: r.\n  -> [c]\n");
    writeFileSync(join(dir, "arguments/b1.argdown"), "<b1>\n\n(1) p\n----\n(2) [d]\n");
    writeFileSync(join(dir, "main.argdown"), "@include(map.argdown)\n@include(arguments/a2.argdown)\n@include(arguments/b1.argdown)\n");
    expect(await groups(join(dir, "main.argdown"))).toEqual({ a1: "A", c: "A", a2: "A > A1", b1: "B", d: "B", r: "-" });
  });
});

describe("unknown relations (schema 1 stopgap)", () => {
  const arg = { file: "f", formalized: true, validity: "pass", relevance: "pass", relations: "fail" } as const;
  const v = { arguments: { A: arg, B: arg, C: { ...arg, relations: "pass" as const } }, edges: [], global: { relations: "pass" as const } };
  const r = (id: string, title: string, severity = "warning") => ({ id, severity, message: `<${title}>: (5) -> [X]: …` });

  it("a fail that only comes from relation-unknown warnings is unknown", () => {
    const dir = mkdtempSync(join(tmpdir(), "gallery-"));
    mkdirSync(join(dir, "checks"));
    writeFileSync(join(dir, "checks/validate.json"), JSON.stringify({ results: [
      r("formalization.relation-unknown", "A"), r("formalization.relation-unchecked", "A", "info"),
      r("formalization.relation-unknown", "B"), r("formalization.relation-fails", "B", "error"),
    ] }));
    const out = undecidedRelations(dir, v);
    expect([out.arguments.A.relations, out.arguments.B.relations, out.arguments.C.relations]).toEqual(["unknown", "fail", "pass"]);
  });

  it("without validate.json nothing changes", () => {
    expect(undecidedRelations(mkdtempSync(join(tmpdir(), "gallery-")), v)).toBe(v);
  });
});

describe("badge", () => {
  it("links the badge image to the CAA page", () => {
    expect(badgeMarkdown("https://x.org/caa/a-b-showcase-1/"))
      .toBe("[![View in argunauts-atlas](https://img.shields.io/badge/view_in-argunauts--atlas-3e8eaf)](https://x.org/caa/a-b-showcase-1/)");
  });
});

describe("work tree", () => {
  const page = (p: string) => `/caa/x/${p}`;
  it("maps the bundle back to work/, directories first, with … for the rest", () => {
    const t = workTree(get("medium"), page);
    expect(t.children!.map((c) => c.name)).toEqual(["annotations", "reconstructions", "rfcs", "spec.md", "synopsis.md", "…"]);
    const rec = t.children!.find((c) => c.name === "reconstructions")!;
    expect(rec.children!.map((c) => c.name)).toEqual(["arguments", "main.argdown", "map.argdown"]);
    const args = rec.children![0].children!;
    expect(args).toHaveLength(10);
    expect(args.at(-1)!.name).toBe("argument-10.argdown"); // natural order
    expect(args[0].href).toBe("https://github.com/fake/medium/blob/showcase-1/work/reconstructions/arguments/argument-1.argdown");
    expect(args[0].note?.href).toBe("/caa/x/arguments/argument-1/");
    expect(t.children![0].children![0]).toMatchObject({ name: "debate.yml", note: { href: "/caa/x/annotation/debate/" } });
  });

  it("renders FileTree markup", () => {
    const html = fileTreeHtml(workTree(get("small"), page));
    expect(html).toMatch(/^<ul><li>work\/<ul>/);
    expect(html).toContain("<li>…</li>");
  });
});
