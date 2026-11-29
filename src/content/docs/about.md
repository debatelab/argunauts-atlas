---
title: About
description: What the atlas shows and how to add a CAA.
---

A **comprehensive argumentation analysis (CAA)** annotates the arguments in a set of
source texts, maps them, and reconstructs and formalizes the key ones. Each CAA in
this atlas was made with the
[Argunauts template](https://github.com/debatelab/argunauts-template) by a team of
AI agents, and is published by its repository as a *showcase release*.

For each CAA the atlas shows the argument map, the reconstructions with their
logical checks, the annotated passages of the source texts, and how the analysis
was made: settings, models and runs.

## Failed checks on maps

Maps keep the colours of their Argdown files and mark failed checks on top:

- **Dotted purple-pink border**: one of the argument's checks fails.
- **Dotted edge**: the edge's grounding check fails.

## Add a CAA

1. In the CAA repository (public, on GitHub): fill in `showcase.yaml`, tag
   `showcase-<n>`, run `just showcase-export`, and attach `showcase.tar.gz` to the
   release.
2. Add `{ repo: <owner>/<repo>, release: showcase-<n> }` to
   [`gallery.yaml`](https://github.com/debatelab/argunauts-atlas/blob/main/gallery.yaml)
   in a pull request. Optionally add `tags: [...]`; they are shown after the
   topics from `showcase.yaml`.
3. Once the CAA is in the atlas, link its README back to its atlas page.

:::tip[Badge for the CAA's README]
The CAA's overview page shows this snippet with its own link filled in:

```md
[![View in argunauts-atlas](https://img.shields.io/badge/view_in-argunauts--atlas-3e8eaf)](https://debatelab.github.io/argunauts-atlas/caa/<owner>-<repo>-showcase-<n>/)
```
:::
