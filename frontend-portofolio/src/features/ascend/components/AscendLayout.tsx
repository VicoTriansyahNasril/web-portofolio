import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Nav from "./Nav";
import Footer from "./Footer";
import Starfield from "./Starfield";
import { useProfile } from "../useAscendData";
import { arrived } from "../worldVeil";
import "../ascend.css";

/** Shell of the public site: dark space theme, fixed nav, footer with live visitors. */
export default function AscendLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = useProfile();
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  const isLog = pathname.startsWith("/journal");

  // lift the world-transition veil once this page has mounted
  useEffect(() => {
    arrived(isLog ? "log" : "space");
  }, [isLog, pathname]);

  useEffect(() => {
    document.body.classList.add("asc-body");
    return () => document.body.classList.remove("asc-body");
  }, []);

  return (
    <div className={isLog ? "asc log" : "asc"} id="asc-root">
      {!isHome && !isLog && <Starfield />}
      <div className="vignette" />
      <div className="grain" />
      <Nav resumeUrl={profile?.resume_url} />
      <div className="content">{children}</div>
      {!isHome && <Footer name={profile?.full_name} />}
    </div>
  );
}
