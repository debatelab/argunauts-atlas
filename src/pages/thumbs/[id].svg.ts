import type { APIRoute } from "astro";
import { render } from "../../argdown.ts";
import { bundle, loadBundles } from "../../bundles.ts";

export const getStaticPaths = () => loadBundles().map((b) => ({ params: { id: b.id } }));

export const GET: APIRoute = async ({ params }) => {
  const b = bundle(params.id!);
  const { svg } = await render(`${b.dir}/reconstructions/main.argdown`, b.verdicts, "map");
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
};
