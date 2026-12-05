/**
 * Path of the 1200×630 preview card generated at build time for a page
 * (scripts/prerender.mjs → seo/lib.mjs `cardPath`; a test keeps them equal).
 */
export const cardFor = (pathname: string) =>
  pathname === "/" || pathname === ""
    ? "/og/home.png"
    : `/og${pathname.replace(/\/+$/, "")}.png`;
