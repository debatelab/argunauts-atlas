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

## Map colours

- **Green**: argument reconstructed and formalized; its checks pass.
- **Red**: a check fails (argument), or the edge is not grounded in the
  reconstructions.
- **Grey**: argument not reconstructed.

## Add a CAA

1. In the CAA repository (public, on GitHub): fill in `showcase.yaml`, tag
   `showcase-<n>`, run `just showcase-export`, and attach `showcase.tar.gz` to the
   release.
2. Add `{ repo: <owner>/<repo>, release: showcase-<n> }` to
   [`gallery.yaml`](https://github.com/debatelab/argunauts-atlas/blob/main/gallery.yaml)
   in a pull request. Optionally add `tags: [...]`; they are shown after the
   topics from `showcase.yaml`.
3. Once the CAA is in the atlas, add the badge to its README. The CAA's overview
   page shows the snippet with its link:

   ```md
   [![View in argunauts-atlas](https://img.shields.io/badge/view_in-argunauts--atlas-3e8eaf)](https://debatelab.github.io/argunauts-atlas/caa/<owner>-<repo>-showcase-<n>/)
   ```
