# Argunauts Atlas

Static site listing comprehensive argumentation analyses (CAAs) made with the
[Argunauts template](https://github.com/debatelab/argunauts-starter), from their
showcase releases (RFC 0015). Served at <https://debatelab.github.io/argunauts-atlas>.

## Add a CAA

In the CAA repository (public, GitHub): fill in `showcase.yaml`, tag `showcase-<n>`,
run `just showcase-export`, attach `showcase.tar.gz` to the release. Then add one
entry to [`gallery.yaml`](gallery.yaml) in a pull request:

```yaml
entries:
  - repo: <owner>/<repo>
    release: showcase-<n>
    tags: [<tag>, ...]   # optional; shown after the CAA's own topics
```

Once merged, link the CAA's README to its page with the atlas badge (shields.io); each CAA's
overview page shows the snippet:

```md
[![View in argunauts-atlas](https://img.shields.io/badge/view_in-argunauts--atlas-3e8eaf)](https://debatelab.github.io/argunauts-atlas/caa/<owner>-<repo>-showcase-<n>/)
```

## Develop

Node 22.23 or later (`.nvmrc`).

```sh
npm ci
npm run fetch        # gallery.yaml → .cache/bundles/ (fixtures/ while `fixtures: true`)
npm run fetch -- --allow-private   # local preview of CAAs whose repositories are still private
npm test
npm run dev          # or: npm run build && npm run preview
npm run fake         # regenerate the four fake bundles in fixtures/
```

| File | Role |
|---|---|
| `scripts/fetch.ts` | Downloads release assets (`gh`), or unpacks `fixtures/` |
| `scripts/fake-bundles.ts` | Four seeded fake bundles for development and tests |
| `src/schema.ts` | Bundle schema 2 (still reads schema 1), copied from the template (`harness/toolkit/src/showcase/schema.ts`) |
| `src/bundles.ts` | Loads, checks and groups bundles |
| `src/argdown.ts` | Argdown's own export to `<argdown-map>`, plus verdict colours |
| `src/pages/` | Index, CAA pages (overview, map, arguments, corpus, process), variants |

## Design

Starlight defaults, a few CSS variables in `src/styles.css`, no client-side code
of our own. Design decisions are recorded here once real CAAs are in the atlas.

## License

Code: [GNU Affero General Public License v3.0 or later](LICENSE), as in the
[Argunauts template](https://github.com/debatelab/argunauts-starter), from which
`src/schema.ts` is copied. CAA content shown on the site remains under the
license of its source repository.
