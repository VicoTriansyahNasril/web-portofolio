import { useActiveVisitors } from "@/hooks/useActiveVisitors";
import { useSiteCopy } from "@/features/siteCopy/useSiteCopy";

export default function Footer({ name }: { name?: string }) {
  const visitors = useActiveVisitors();
  const { t } = useSiteCopy();
  return (
    <footer className="foot-bar">
      <span>
        © {new Date().getFullYear()} {name || "Portfolio"} · {t("footer.note")}
      </span>
      <span className="mono online" title="Pengunjung yang sedang online">
        <i />
        {visitors} online
      </span>
    </footer>
  );
}
