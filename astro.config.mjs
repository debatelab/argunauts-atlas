// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

export default defineConfig({
  site: "https://debatelab.github.io",
  base: "/argunauts-gallery",
  integrations: [
    starlight({
      title: "Argunauts gallery",
      description: "Comprehensive argumentation analyses made with the Argunauts template.",
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/debatelab/argunauts-gallery" }],
      pagination: false,
      customCss: ["./src/styles.css"],
      sidebar: [
        { label: "Gallery", link: "/" },
        { label: "About", link: "/about/" },
      ],
    }),
  ],
});
