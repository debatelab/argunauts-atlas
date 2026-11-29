// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import starlightThemeNord from "starlight-theme-nord";

export default defineConfig({
  site: "https://debatelab.github.io",
  base: "/argunauts-atlas",
  integrations: [
    starlight({
      plugins: [starlightThemeNord()],
      title: "Argunauts Atlas",
      description: "Comprehensive argumentation analyses made with the Argunauts template.",
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/debatelab/argunauts-atlas" }],
      pagination: false,
      customCss: ["./src/styles.css"],
      sidebar: [
        { label: "Atlas", link: "/" },
        { label: "About", link: "/about/" },
      ],
    }),
  ],
});
