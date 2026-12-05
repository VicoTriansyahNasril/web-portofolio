import type { Achievement } from "@/features/achievements/types";
import { yearOf } from "../useAscendData";
import { useSiteCopy } from "@/features/siteCopy/useSiteCopy";
import { Inline } from "@/features/siteCopy/rich";

const COLORS = [
  "var(--amber)",
  "var(--sage)",
  "var(--copper)",
  "var(--slate)",
  "var(--lilac)",
  "var(--rose)",
];

export default function AchievementsSection({
  achievements,
}: {
  achievements: Achievement[];
}) {
  const { t } = useSiteCopy();
  if (!achievements.length) return null;
  return (
    <div className="wrap" id="achievements" style={{ marginTop: 120 }}>
      <div className="sechead reveal">
        <div>
          <span className="mono">04 — {t("achievements.label")}</span>
          <h2 className="h2" style={{ marginTop: 12 }}>
            <Inline text={t("achievements.title")} />
          </h2>
        </div>
      </div>
      <div className="ach reveal">
        {achievements.map((a, i) => {
          const inner = (
            <>
              <span className="y">{yearOf(a.date)}</span>
              <div>
                <h4>{a.title}</h4>
                <small>{a.issuer}</small>
                {a.description && <p className="ach-d">{a.description}</p>}
              </div>
              {a.credential_url && (
                <span className="go">
                  {a.link_text || "Lihat kredensial"} ↗
                </span>
              )}
            </>
          );
          const style = { ["--c" as string]: COLORS[i % COLORS.length] };
          return a.credential_url ? (
            <a
              key={a.id}
              style={style}
              href={a.credential_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {inner}
            </a>
          ) : (
            <div key={a.id} className="ach-card" style={style}>
              {inner}
            </div>
          );
        })}
      </div>
    </div>
  );
}
