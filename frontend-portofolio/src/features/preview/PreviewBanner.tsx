import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";

/** Shown on a public page opened as a draft preview; keeps it out of search. */
export default function PreviewBanner({
  draft,
  adminPath,
}: {
  draft: boolean;
  adminPath: string;
}) {
  return (
    <div className="pv-banner" role="status">
      <Helmet>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <span className="mono">Pratinjau</span>
      {draft
        ? "Draft ini belum terlihat oleh pengunjung."
        : "Versi tersimpan saat ini (sudah tayang)."}
      <Link to={adminPath}>Kembali ke admin →</Link>
    </div>
  );
}
