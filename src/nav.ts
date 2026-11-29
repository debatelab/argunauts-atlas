/** Site links (with the base path) and the sidebar of a CAA's pages. */
import { argumentTitle, type Bundle } from "./bundles.ts";

export const url = (path: string) => `${import.meta.env.BASE_URL.replace(/\/$/, "")}${path}`;

/**
 * Overview and its subpages, the same as the cards on the overview. Arguments and Annotation
 * are groups: their index first, then one page per argument or annotated document.
 */
export function caaSidebar(b: Bundle) {
  const at = `/caa/${b.id}`;
  const docs = Object.keys(b.annotations);
  return [
    { label: "Atlas", link: "/" },
    {
      label: b.manifest.title,
      items: [
        { label: "Overview", link: `${at}/` },
        { label: "Map", link: `${at}/map/` },
        ...(b.arguments.length
          ? [{
              label: "Arguments",
              collapsed: b.arguments.length > 12,
              items: [{ label: "All arguments", link: `${at}/arguments/` }, ...argumentLinks(b, at)],
            }]
          : []),
        ...(docs.length
          ? [{
              label: "Annotation",
              items: [
                { label: "All documents", link: `${at}/annotation/` },
                ...docs.map((d) => ({ label: d, link: `${at}/annotation/${d}/` })),
              ],
            }]
          : []),
        { label: "Analysis", link: `${at}/analysis/` },
        { label: "Files", link: `${at}/files/` },
        { label: "Process", link: `${at}/process/` },
      ],
    },
    { label: "About", link: "/about/" },
  ];
}

/** Argument pages, labelled with the argument's title (else the slug), in natural order. */
function argumentLinks(b: Bundle, at: string) {
  return b.arguments
    .map((s) => ({ label: argumentTitle(b, s), link: `${at}/arguments/${s}/` }))
    .sort((x, y) => x.label.localeCompare(y.label, undefined, { numeric: true }));
}
