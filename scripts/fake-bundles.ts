/**
 * Writes four fake showcase bundles (schema 1, so they exercise the backwards-compatible path) to fixtures/<name>.tar.gz.
 * Seeded: every run writes the same bundles. Real bundles come from
 * `just showcase-export` in a CAA repository (RFC 0015).
 */
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import * as tar from "tar";
import { Manifest, Verdicts, type Annotations } from "../src/schema.ts";

interface Spec {
  name: string;
  args: number;
  claims: number;
  reconstructed: number;
  formalized: number;
  ungrounded: number; // edges that fail grounding
  invalid?: number; // formalized arguments that fail validity
  failing?: string; // a check that fails, besides those failed by `ungrounded` and `invalid`
  sections: number;
  model: string;
  runs: number;
  seed: number;
}

const SPECS: Spec[] = [
  { name: "small", args: 10, claims: 4, reconstructed: 4, formalized: 4, ungrounded: 0, sections: 1, model: "kit/model-a", runs: 1, seed: 1 },
  { name: "medium", args: 30, claims: 10, reconstructed: 10, formalized: 5, ungrounded: 0, sections: 1, model: "kit/model-a", runs: 3, seed: 2 },
  { name: "medium-variant", args: 30, claims: 10, reconstructed: 10, formalized: 3, ungrounded: 2, invalid: 1, failing: "annotation validate", sections: 1, model: "kit/model-b", runs: 2, seed: 3 },
  { name: "large", args: 100, claims: 30, reconstructed: 30, formalized: 15, ungrounded: 0, sections: 3, model: "kit/model-a", runs: 5, seed: 4 },
];

const CHECKS = [
  "corpus lint", "synopsis lint", "spec lint", "spec validate",
  "annotation lint", "annotation validate", "map lint", "map validate",
  "reconstruction lint", "reconstruction validate", "formalization lint", "formalization validate",
  "alignment validate",
];
const ROLES = ["project-manager", "annotator", "mapper", "reconstructor", "review-lead"];
const WORDS = ("policy option cost benefit risk evidence household market state citizens freedom harm public debate "
  + "school health safety law right duty study effect trust fairness future children income energy climate").split(" ");

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sentence(r: () => number, n: number): string {
  const w = Array.from({ length: n }, () => WORDS[Math.floor(r() * WORDS.length)]);
  return w[0][0].toUpperCase() + w.join(" ").slice(1) + ".";
}

const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
const write = (file: string, text: string) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

/** The corpus is shared by name: medium and medium-variant get the same text (same variant group). */
function corpus(paragraphs: number, seed: number): string[] {
  const r = rng(seed);
  return Array.from({ length: paragraphs }, () => Array.from({ length: 3 }, () => sentence(r, 8 + Math.floor(r() * 6))).join(" "));
}

async function bundle(s: Spec): Promise<void> {
  const r = rng(s.seed);
  const repo = `fake/${s.name}`;
  const tag = "showcase-1";
  const dir = mkdtempSync(join(tmpdir(), "fake-bundle-"));

  // Corpus: one paragraph per claim and argument, separated by blank lines (not in the bundle).
  const paras = corpus(s.claims + s.args, s.name === "medium-variant" ? 2 : s.seed);
  const corpusText = paras.join("\n\n") + "\n";
  const lineOf = (i: number) => 2 * i + 1;

  const claim = (k: number) => `Claim ${k + 1}`;
  const arg = (i: number) => `Argument ${i + 1}`;
  const target = Array.from({ length: s.args }, (_, i) => i < s.reconstructed ? i % s.claims : Math.floor(r() * s.claims));
  const attacks = Array.from({ length: s.args }, (_, i) => i >= s.reconstructed && r() < 0.4);

  // map.argdown
  const perSection = Math.ceil(s.claims / s.sections);
  let map = `/* Fake map: ${repo} */\n\n`;
  for (let sec = 0; sec < s.sections; sec++) {
    if (s.sections > 1) map += `# Section ${sec + 1}\n\n`;
    for (let k = sec * perSection; k < Math.min(s.claims, (sec + 1) * perSection); k++) {
      map += `[${claim(k)}]: ${sentence(r, 7)}\n\n`;
      for (let i = 0; i < s.args; i++) {
        if (target[i] !== k) continue;
        map += `<${arg(i)}>: ${sentence(r, 12)}\n  ${attacks[i] ? "->" : "+>"} [${claim(k)}]\n\n`;
      }
    }
  }

  // Argument files (reconstructed arguments support their claim).
  const files: string[] = [];
  const formula = (i: number, f: string) => (i < s.formalized ? `\n  {formula: "${f}"}` : "");
  for (let i = 0; i < s.reconstructed; i++) {
    const k = target[i];
    const file = `argument-${i + 1}.argdown`;
    files.push(file);
    write(join(dir, "reconstructions/arguments", file),
      `<${arg(i)}>\n\n(1) [Premise ${i + 1}]: ${sentence(r, 9)}${formula(i, `p${i + 1}`)}\n`
      + `(2) If ${sentence(r, 6).slice(0, -1).toLowerCase()}, then ${claim(k).toLowerCase()} holds.${formula(i, `(=> p${i + 1} c${k + 1})`)}\n`
      + `-- {"from": [1, 2], "scheme": "modus ponens"} --\n(3) [${claim(k)}]${formula(i, `c${k + 1}`)}\n`);
  }
  write(join(dir, "reconstructions/map.argdown"), map);
  write(join(dir, "reconstructions/main.argdown"),
    `===\ntitle: Fake CAA ${s.name}\n===\n\n@include(map.argdown)\n${files.map((f) => `@include(arguments/${f})`).join("\n")}\n`);

  // Spans: one per claim and argument; its paragraph is the span text.
  const url = `https://github.com/${repo}/blob/${tag}/corpus/debate.md`;
  const items: Annotations["items"] = [
    ...Array.from({ length: s.claims }, (_, k) => ({ id: `C${k + 1}`, kind: "claim" as const, labels: [claim(k)], text: paras[k], lines: [lineOf(k), lineOf(k)] as [number, number] })),
    ...Array.from({ length: s.args }, (_, i) => ({ id: `A${i + 1}`, kind: "argument" as const, labels: [arg(i)],
      ...(attacks[i] ? { attacks: [`C${target[i] + 1}`] } : { supports: [`C${target[i] + 1}`] }),
      text: paras[s.claims + i], lines: [lineOf(s.claims + i), lineOf(s.claims + i)] as [number, number] })),
  ];
  write(join(dir, "annotations/debate.json"), json({ source: "corpus/debate.md", url, items }));

  // Verdicts.
  const verdicts: Verdicts = { arguments: {}, edges: [], global: { relations: "pass" } };
  for (let i = 0; i < s.reconstructed; i++) {
    const f = i < s.formalized;
    const v = f ? "pass" : "skipped";
    const validity = i < (s.invalid ?? 0) ? "fail" : v;
    verdicts.arguments[arg(i)] = { file: `reconstructions/arguments/${files[i]}`, formalized: f, validity, relevance: v, relations: v };
  }
  let failed = 0;
  for (let i = 0; i < s.args; i++) {
    const grounded = i >= s.reconstructed ? "unchecked" : failed++ < s.ungrounded ? "fail" : "pass";
    verdicts.edges.push({ from: arg(i), fromType: "argument", to: claim(target[i]), toType: "statement",
      kind: attacks[i] ? "attack" : "support", grounded });
  }
  write(join(dir, "checks/verdicts.json"), json(Verdicts.parse(verdicts)));

  // Check reports (the template's Report shape, minimal).
  // Failing verdicts fail the check that produced them (RFC 0015 §4.5).
  const failing = new Set([s.failing, s.invalid ? "formalization validate" : undefined, s.ungrounded ? "alignment validate" : undefined]);
  const outcome = Object.fromEntries(CHECKS.map((c) => [c, failing.has(c) ? "FAILED" : "passed"]));
  const allPass = !Object.values(outcome).includes("FAILED");
  const report = (check: string, stats: object, passed = true) => ({ tool: "caa", artifact: "all", check, passed, results: [],
    summary: { errors: passed ? 0 : 1, warnings: 0, infos: 0 }, stats });
  const supports = attacks.filter((a) => !a).length;
  const mapStats = { arguments: s.args, claims: s.claims, reconstructed: s.reconstructed, supports, attacks: s.args - supports };
  write(join(dir, "checks/validate.json"), json(report("validate", { checks: outcome }, allPass)));
  write(join(dir, "checks/stats.json"), json(report("stats", { map: mapStats, annotation: { spans: { arguments: s.args, claims: s.claims }, coverage: 0.8 } })));
  write(join(dir, "checks/evaluate.json"), json(report("evaluate", { judgment: { open: 12 } })));

  // Process: spec, one RFC, run logs, run stats.
  write(join(dir, "process/spec.md"), "---\nprofile: systematic\nformalize: selected\napprove_breaking_changes: false\nscreening: {enabled: true}\n---\n\n# Spec (fake)\n");
  write(join(dir, "process/rfcs/0001-scope.md"), "# RFC 0001: Scope of the analysis\n\nApproved by the principal.\n");
  const tokens = { input: 0, output: 0, reasoning: 0, cache_read: 0, cache_write: 0 };
  const byRole: Record<string, { sessions: number; tokens: typeof tokens; models: string[] }> = {};
  let sessions = 0, minutes = 0;
  const day = (n: number) => `2026-11-${String(10 + n).padStart(2, "0")}T09:00:00Z`;
  for (let n = 0; n < s.runs; n++) {
    const logSessions = ROLES.map((role) => {
      const t = { input: Math.floor(2e5 + r() * 8e5), output: Math.floor(2e4 + r() * 6e4), reasoning: Math.floor(r() * 3e4), cache_read: Math.floor(r() * 5e5), cache_write: 0 };
      for (const k of Object.keys(tokens) as (keyof typeof tokens)[]) tokens[k] += t[k];
      const b = (byRole[role] ??= { sessions: 0, tokens: { ...tokens, input: 0, output: 0, reasoning: 0, cache_read: 0, cache_write: 0 }, models: [s.model] });
      b.sessions++;
      for (const k of Object.keys(t) as (keyof typeof tokens)[]) b.tokens[k] += t[k];
      sessions++;
      return { id: `ses_${s.name}_${n}_${role}`, role, models: { [s.model]: { messages: 20, tokens: t } } };
    });
    minutes += 40 + Math.floor(r() * 80);
    write(join(dir, `process/runs/2026111${n}-0900-ses_${s.name}_${n}.json`), json({ schema: 1, id: `ses_${s.name}_${n}`, started: day(n), sessions: logSessions }));
  }
  const runStats = { schema: 1, runs: s.runs, sessions, first: day(0), last: day(s.runs - 1), wall_minutes: minutes, tokens,
    by_model: { [s.model]: { sessions, messages: sessions * 20, tokens } }, by_role: byRole, human_turns: 0, tool_calls: sessions * 40, tool_failures: 3, tool_refusals: 1 };
  write(join(dir, "process/runs/stats.json"), json(runStats));
  write(join(dir, "synopsis.md"), `# Synopsis\n\n${sentence(r, 30)}\n`);

  // Manifest.
  const sha = createHash("sha256").update(corpusText).digest("hex");
  const manifest = Manifest.parse({
    schema: 1, id: `${repo}@${tag}`, repo, release: tag,
    title: `Fake debate (${s.name})`,
    summary: `Generated test bundle: ${s.args} arguments, ${s.claims} claims, ${s.reconstructed} reconstructed. Not a real analysis.`,
    topics: ["placeholder"],
    language: "en",
    authors: [{ name: "Fake Principal", role: "principal" }],
    corpus: [{ file: "debate.md", citation: "Placeholder text generated for testing.", words: corpusText.split(/\s+/).filter(Boolean).length, sha256: sha }],
    template: { version: "0.3.0", commit: "0".repeat(40) },
    spec: { profile: "systematic", formalize: "selected", approve_breaking_changes: false, screening: true },
    checks: { all_validate: allPass, checks: outcome },
    stats: { ...mapStats, formalized: s.formalized, spans: s.args + s.claims, coverage: 0.8 },
    runs: { runs: s.runs, sessions, first: runStats.first, last: runStats.last, wall_minutes: minutes, human_turns: 0, tokens,
      models_by_role: Object.fromEntries(ROLES.map((x) => [x, [s.model]])) },
    built: { at: "2026-11-24T00:00:00.000Z", toolkit: "0.3.0", argdown: "2.0.3" },
  });
  write(join(dir, "manifest.json"), json(manifest));

  mkdirSync("fixtures", { recursive: true });
  await tar.create({ gzip: true, file: join("fixtures", `${s.name}.tar.gz`), cwd: dir, portable: true, mtime: new Date(0) }, ["."]);
  rmSync(dir, { recursive: true, force: true });
  console.log(`fixtures/${s.name}.tar.gz`);
}

for (const s of SPECS) await bundle(s);
