/** Skills grouped by the CMS "group" field, in the admin-defined group order, with plain-language titles. */
import { useMemo } from "react";
import type { Skill } from "@/features/skills/types";
import { useSiteCopy } from "@/features/siteCopy/useSiteCopy";
import { Inline } from "@/features/siteCopy/rich";

const COLORS = [
  "var(--slate)",
  "var(--copper)",
  "var(--rose)",
  "var(--sage)",
  "var(--lilac)",
  "var(--amber)",
];

export default function SkillsSection({
  skills,
  groupOrder,
}: {
  skills: Skill[];
  groupOrder?: string;
}) {
  const { t, skillGroup } = useSiteCopy();
  const groups = useMemo(() => {
    const map = new Map<string, Skill[]>();
    [...skills]
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .forEach((s) => {
        const g = (s.group || "Lainnya").trim();
        map.set(g, [...(map.get(g) ?? []), s]);
      });
    let order = [...map.keys()];
    try {
      const o: unknown = groupOrder ? JSON.parse(groupOrder) : null;
      if (Array.isArray(o) && o.length)
        order.sort(
          (a, b) => (o.indexOf(a) + 1 || 999) - (o.indexOf(b) + 1 || 999),
        );
      else order = order.sort();
    } catch {
      order = order.sort();
    }
    return order.map((name, i) => {
      const { title, desc } = skillGroup(name);
      return {
        name,
        title,
        desc,
        color: COLORS[i % COLORS.length],
        items: map.get(name)!,
      };
    });
  }, [skills, groupOrder, skillGroup]);

  if (!groups.length) return null;
  return (
    <div className="wrap" id="skills">
      <div className="sechead reveal">
        <div>
          <span className="mono">03 — {t("skills.label")}</span>
          <h2 className="h2" style={{ marginTop: 12 }}>
            <Inline text={t("skills.title")} />
          </h2>
        </div>
        <p>{t("skills.intro")}</p>
      </div>
      <div className="skgrid reveal">
        {groups.map((g) => (
          <div
            className="sk"
            key={g.name}
            style={{ ["--c" as string]: g.color }}
          >
            <div className="skh">
              <span className="ski" />
              <div>
                <h4>{g.title}</h4>
                {g.title !== g.name && <small>{g.name}</small>}
              </div>
              <b>{g.items.length}</b>
            </div>
            {g.desc && <p>{g.desc}</p>}
            <div className="skc">
              {g.items.map((s) => (
                <span key={s.id}>{s.name}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
