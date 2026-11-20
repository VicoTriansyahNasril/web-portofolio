import { useActiveVisitors } from "@/hooks/useActiveVisitors";

export default function Footer({ name }: { name?: string }) {
  const visitors = useActiveVisitors();
  return (
    <footer className="foot-bar">
      <span>
        © {new Date().getFullYear()} {name || "Portfolio"} · Dibangun dengan Go
        &amp; React
      </span>
      <span className="mono online" title="Pengunjung yang sedang online">
        <i />
        {visitors} online
      </span>
    </footer>
  );
}
