// Copy of argumentation-analysis-template harness/toolkit/src/showcase/schema.ts (bundle schema 2,
// RFC 0019), still accepting schema 1 bundles (which never contain relations "unknown"), and with the optional `license` the CAA repositories' harness adds (not yet in the template).
/**
 * Showcase bundle schema (RFC 0015 §3, §4): `showcase.yaml` at the repository
 * root, and the bundle's `manifest.json`, `checks/verdicts.json` and
 * `annotations/<doc>.json`. Exported as JSON Schema into each bundle
 * (`schema.json`).
 */
import { z } from "zod";

export const SCHEMA = 2;
export const SUPPORTED_SCHEMAS: readonly number[] = [1, 2];

const text = z.string().min(1);

/** `showcase.yaml` (RFC 0015 §3); written by the principal. */
export const ShowcaseYaml = z.strictObject({
  title: text,
  summary: z.string(),
  topics: z.array(text),
  language: text,
  authors: z.array(z.strictObject({ name: text, role: text })),
  license: text.optional(), // SPDX identifier; covers the analysis, not the quoted corpus spans
  corpus: z.record(z.string(), z.strictObject({ citation: text, url: z.url().optional() })),
});

const outcome = z.enum(["passed", "FAILED"]);
const verdict = z.enum(["pass", "fail", "skipped"]);

/** `checks/verdicts.json` (RFC 0015 §4.5). */
export const Verdicts = z.strictObject({
  arguments: z.record(z.string(), z.strictObject({
    file: z.string(),
    formalized: z.boolean(),
    validity: verdict,
    relevance: verdict,
    relations: z.enum(["pass", "fail", "unknown", "skipped"]), // "unknown": Z3 could not decide (schema 2)
  })),
  edges: z.array(z.strictObject({
    from: z.string(),
    fromType: z.enum(["argument", "statement"]),
    to: z.string(),
    toType: z.enum(["argument", "statement"]),
    kind: z.string(),
    line: z.number().int().optional(),
    grounded: z.enum(["pass", "fail", "unchecked", "skipped"]),
  })),
  global: z.strictObject({ relations: z.enum(["pass", "fail"]) }),
});

/** One item of `annotations/<doc>.json` (RFC 0015 §4.3): flat, in file order. */
export const AnnotationItem = z.object({
  id: z.string(),
  kind: z.enum(["section", "argument", "claim"]),
  parent: z.string().optional(),
  title: z.string().optional(),
  summary: z.string().optional(),
  labels: z.array(z.string()).optional(),
  supports: z.array(z.string()).optional(),
  attacks: z.array(z.string()).optional(),
  text: z.string().optional(), // span text; absent for sections
  lines: z.tuple([z.number().int(), z.number().int()]),
});

export const Annotations = z.strictObject({
  source: z.string(),
  url: z.string(),
  items: z.array(AnnotationItem),
});

const count = z.number().int().nonnegative();

/** `manifest.json` (RFC 0015 §4.4). */
export const Manifest = z.strictObject({
  schema: z.union([z.literal(1), z.literal(2)]),
  id: z.string().regex(/^[^/@]+\/[^/@]+@showcase-\d+$/),
  repo: z.string(),
  release: z.string(),
  title: text,
  summary: z.string(),
  topics: z.array(z.string()),
  language: z.string(),
  authors: z.array(z.strictObject({ name: z.string(), role: z.string() })),
  license: z.string().optional(),
  corpus: z.array(z.strictObject({
    file: z.string(),
    citation: z.string(),
    url: z.string().optional(),
    words: count,
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  })),
  template: z.strictObject({ version: z.string(), commit: z.string() }),
  spec: z.strictObject({
    profile: z.string().nullable(),
    formalize: z.enum(["selected", "all"]),
    approve_breaking_changes: z.boolean(),
    screening: z.boolean(),
  }),
  checks: z.strictObject({ all_validate: z.boolean(), checks: z.record(z.string(), outcome) }),
  stats: z.strictObject({
    arguments: count,
    claims: count,
    reconstructed: count,
    formalized: count,
    supports: count,
    attacks: count,
    spans: count,
    coverage: z.number(),
  }),
  runs: z.strictObject({
    runs: count,
    sessions: count,
    first: z.string().nullable(),
    last: z.string().nullable(),
    wall_minutes: count,
    human_turns: count,
    tokens: z.record(z.string(), count),
    models_by_role: z.record(z.string(), z.array(z.string())),
  }),
  built: z.strictObject({ at: z.string(), toolkit: z.string(), argdown: z.string() }),
});

export type ShowcaseYaml = z.infer<typeof ShowcaseYaml>;
export type Verdicts = z.infer<typeof Verdicts>;
export type AnnotationItem = z.infer<typeof AnnotationItem>;
export type Annotations = z.infer<typeof Annotations>;
export type Manifest = z.infer<typeof Manifest>;

/** JSON Schema of the bundle files, written to `schema.json`. */
export function jsonSchema(): unknown {
  return {
    $comment: `CAA showcase bundle, schema ${SCHEMA} (RFC 0015)`,
    manifest: z.toJSONSchema(Manifest),
    verdicts: z.toJSONSchema(Verdicts),
    annotations: z.toJSONSchema(Annotations),
  };
}
