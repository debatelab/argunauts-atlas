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
          ? [{ label: "Arguments", collapsed: b.arguments.length > 12, items: b.arguments.map((s) => ({ label: s, link: `${at}/arguments/${s}/` })) }]
          : []),
        ...Object.keys(b.annotations).map((d) => ({ label: `Corpus: ${d}`, link: `${at}/corpus/${d}/` })),
        { label: "Process", link: `${at}/process/` },
      ],
    },
    { label: "About", link: "/about/" },
  ];
}
