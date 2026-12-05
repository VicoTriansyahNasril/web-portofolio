import { Link } from "react-router-dom";
import SEO from "@/components/ui/SEO";

export default function NotFound() {
  return (
    <div
      className="wrap page-loading"
      style={{ flexDirection: "column", gap: 18, textAlign: "center" }}
    >
      <SEO title="404" />
      <span className="mono">404 — di luar peta</span>
      <h1 className="h2">
        Halaman ini <i>tidak ada</i> di orbit mana pun.
      </h1>
      <Link className="btn fill" to="/">
        ← Kembali ke tata surya
      </Link>
    </div>
  );
}
