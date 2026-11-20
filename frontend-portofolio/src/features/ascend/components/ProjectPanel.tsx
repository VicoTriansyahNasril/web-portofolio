import { transformedFileUrl } from "@/utils/url";
import { hostOf, projectPeriod, type ProjectView } from "../useAscendData";

interface Props {
  p: ProjectView;
  index: number;
  total: number;
  onOpen: (i: number) => void;
}

/** Right-hand info panel shown while a project's planet is in view during the fly-through. */
export default function ProjectPanel({ p, index, total, onOpen }: Props) {
  const host = hostOf(p.demo_url) || hostOf(p.repo_url) || `${p.slug}`;
  const kicker = [
    `Project ${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`,
    p.is_featured ? "Featured" : "",
    p.stack[0] ?? "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="panel" data-panel style={{ ["--sc" as string]: p.color }}>
      <span className="k">{kicker}</span>
      {p.cover_url && (
        <div className="shot">
          <div className="tb">
            <i />
            <i />
            <i />
            <span>{host}</span>
          </div>
          <img
            src={transformedFileUrl(p.cover_url, { width: 900 })}
            alt={`Tampilan ${p.title}`}
            loading="lazy"
          />
        </div>
      )}
      <h3
        style={
          p.title.length > 22
            ? { fontSize: "clamp(28px,3vw,44px)", lineHeight: 1.05 }
            : undefined
        }
      >
        {p.title}
      </h3>
      {p.summary && <p className="clamp">{p.summary}</p>}
      <div className="chips">
        {p.role && <span className="role">Saya: {p.role}</span>}
        {p.stack.length > 0 && <span className="lbl">dibangun dengan</span>}
        {p.stack.slice(0, 6).map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
      <div className="foot">
        <button type="button" className="go" onClick={() => onOpen(index)}>
          Buka studi kasus <i>↗</i>
        </button>
        {p.repo_url && (
          <a
            className="code"
            href={p.repo_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            &lt;/&gt; Lihat kode
          </a>
        )}
        {p.demo_url && (
          <a
            className="code"
            href={p.demo_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Demo ↗
          </a>
        )}
        <span>{projectPeriod(p)}</span>
      </div>
    </div>
  );
}
