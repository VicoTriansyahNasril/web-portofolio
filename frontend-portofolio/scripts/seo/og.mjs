/**
 * 1200×630 link-preview cards in the site's look (night sky, Fraunces
 * title, mono eyebrow), rendered at build time with satori + resvg: no
 * server or paid function involved.
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { clip } from "./lib.mjs";

const require = createRequire(import.meta.url);
const font = (pkg, file) =>
  readFile(require.resolve(`@fontsource/${pkg}/files/${file}`));

let fontsP;
const fonts = () =>
  (fontsP ??= Promise.all([
    font("fraunces", "fraunces-latin-300-normal.woff").then((data) => ({
      name: "Fraunces",
      data,
      weight: 300,
    })),
    font("geist-sans", "geist-sans-latin-400-normal.woff").then((data) => ({
      name: "Geist",
      data,
      weight: 400,
    })),
    font("geist-sans", "geist-sans-latin-500-normal.woff").then((data) => ({
      name: "Geist",
      data,
      weight: 500,
    })),
    font("geist-mono", "geist-mono-latin-400-normal.woff").then((data) => ({
      name: "Geist Mono",
      data,
      weight: 400,
    })),
  ]));

const h = (type, style, ...children) => ({
  type,
  props: {
    style,
    children: children
      .flat()
      .filter((c) => c !== null && c !== false && c !== ""),
  },
});

/** title size by length, so long titles still fit in three lines */
const titleSize = (t) =>
  t.length > 70 ? 54 : t.length > 42 ? 64 : t.length > 22 ? 76 : 92;

/**
 * @param {{eyebrow?: string, title: string, subtitle?: string, footer?: string, accent?: string}} card
 * @returns {Promise<Buffer>} PNG
 */
export async function renderCard({
  eyebrow = "",
  title,
  subtitle = "",
  footer = "",
  accent = "#e9b35a",
}) {
  const t = clip(title, 110);
  const tree = h(
    "div",
    {
      width: 1200,
      height: 630,
      display: "flex",
      position: "relative",
      backgroundColor: "#07080f",
      backgroundImage:
        "radial-gradient(circle at 85% 20%, #1b2140 0%, #0b0d18 45%, #07080f 75%)",
      fontFamily: "Geist",
      color: "#ece8df",
    },
    // a planet rising from the corner, lit from the upper left
    h("div", {
      position: "absolute",
      right: -250,
      bottom: -330,
      width: 600,
      height: 600,
      borderRadius: 9999,
      backgroundImage: `radial-gradient(circle at 32% 28%, ${accent} 0%, #3a2f46 48%, #0d0f1c 78%)`,
      opacity: 0.85,
    }),
    // a few stars
    ...[
      [140, 70, 3],
      [520, 40, 2],
      [760, 120, 3],
      [980, 60, 2],
      [1100, 300, 2],
      [560, 612, 2],
      [210, 612, 3],
    ].map(([x, y, r]) =>
      h("div", {
        position: "absolute",
        left: x,
        top: y,
        width: r,
        height: r,
        borderRadius: 9999,
        backgroundColor: "#ece8df",
        opacity: 0.7,
      }),
    ),
    h(
      "div",
      {
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        // offsets, not padding: satori adds padding to an explicit size
        position: "absolute",
        top: 72,
        left: 84,
        right: 84,
        bottom: 64,
      },
      h(
        "div",
        {
          display: "flex",
          alignItems: "center",
          fontFamily: "Geist Mono",
          fontSize: 24,
          letterSpacing: 4,
          color: "#a9a49a",
          textTransform: "uppercase",
        },
        h("div", {
          width: 12,
          height: 12,
          borderRadius: 9999,
          backgroundColor: accent,
          marginRight: 18,
        }),
        clip(eyebrow, 60),
      ),
      h(
        "div",
        { display: "flex", flexDirection: "column", maxWidth: 780 },
        h(
          "div",
          {
            fontFamily: "Fraunces",
            fontWeight: 300,
            fontSize: titleSize(t),
            lineHeight: 1.08,
            letterSpacing: -1.5,
          },
          t,
        ),
        subtitle
          ? h(
              "div",
              {
                marginTop: 28,
                fontSize: 30,
                lineHeight: 1.35,
                color: "#bdb8ad",
                maxWidth: 740,
              },
              clip(subtitle, 140),
            )
          : null,
      ),
      h(
        "div",
        {
          display: "flex",
          fontFamily: "Geist Mono",
          fontSize: 20,
          letterSpacing: 1.5,
          color: "#8d887f",
          maxWidth: 720,
        },
        clip(footer, 80),
      ),
    ),
  );
  const svg = await satori(tree, {
    width: 1200,
    height: 630,
    fonts: await fonts(),
  });
  return new Resvg(svg, { fitTo: { mode: "width", value: 1200 } })
    .render()
    .asPng();
}
