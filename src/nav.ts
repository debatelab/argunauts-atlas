/** Site links (with the base path) and the sidebar of a CAA's pages. */
import type { Bundle } from "./bundles.ts";

export const url = (path: string) => `${import.meta.env.BASE_URL.replace(/\/$/, "")}${path}`;

export function caaSidebar(b: Bundle) {
  const at = `/caa/${b.id}`;
  return [
    { label: "Gallery", link: "/" },
    {
      label: b.manifest.title,
      items: [
        { label: "Overview", link: `${at}/` },
        { label: "Map", link: `${at}/map/` },
        ...(b.arguments.length
          ? [{ label: "Arguments", collapsed: b.arguments.length > 12, items: argumentLinks(b, at) }]
          : []),
        ...Object.keys(b.annotations).map((d) => ({ label: `Corpus: ${d}`, link: `${at}/corpus/${d}/` })),
        { label: "Process", link: `${at}/process/` },
      ],
    },
    { label: "About", link: "/about/" },
  ];
}

/** Argument pages, labelled with the argument's title (else the slug), in natural order. */
function argumentLinks(b: Bundle, at: string) {
  const title = (s: string) =>
    Object.entries(b.verdicts.arguments).find(([, v]) => v.file === `reconstructions/arguments/${s}.argdown`)?.[0] ?? s;
  return b.arguments
    .map((s) => ({ label: title(s), link: `${at}/arguments/${s}/` }))
    .sort((x, y) => x.label.localeCompare(y.label, undefined, { numeric: true }));
}
