/** Skills grouped by the CMS "group" field, in the admin-defined group order, with plain-language titles. */
import { useMemo } from "react";
import type { Skill } from "@/features/skills/types";

const PLAIN: Array<[RegExp, string, string]> = [
  [/front/i, "Tampilan website", "Bagian website yang Anda lihat dan klik."],
  [
    /back|server|api/i,
    "Server & logika",
    "Mesin di balik layar: memproses data, login, dan API.",
  ],
  [/mobile|android|ios|flutter/i, "Aplikasi HP", "Aplikasi Android & iOS."],
  [
    /data|db|sql/i,
    "Penyimpanan data",
    "Tempat data pengguna disimpan dengan aman dan rapi.",
  ],
  [
    /devops|cloud|deploy|tool|infra|ci/i,
    "Rilis & kolaborasi",
    "Membawa aplikasi online dan menjaga kode tim tetap tertata.",
  ],
];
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
      const plain = PLAIN.find(([re]) => re.test(name));
      return {
        name,
        title: plain?.[1] ?? name,
        desc: plain?.[2] ?? "",
        color: COLORS[i % COLORS.length],
        items: map.get(name)!,
      };
    });
  }, [skills, groupOrder]);

  if (!groups.length) return null;
  return (
    <div className="wrap" id="skills">
      <div className="sechead reveal">
        <div>
          <span className="mono">03 — Keahlian</span>
          <h2 className="h2" style={{ marginTop: 12 }}>
            Yang saya <i>kuasai.</i>
          </h2>
        </div>
        <p>
          Dikelompokkan berdasarkan bagian aplikasi yang dikerjakan, dari
          tampilan sampai server.
        </p>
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
