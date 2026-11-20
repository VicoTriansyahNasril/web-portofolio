/**
 * Admin control: pick which planet represents a project on the public site.
 * Renders live previews of every world; "Otomatis" lets the keyword matcher decide.
 */
import { useEffect, useRef, useState } from "react";
import { WORLD_KEYS as ALL_WORLDS } from "../worldKeys";
import {
  atlasPlanetsReady,
  drawAtlasPlanet as drawPlanet,
  prepareAtlasPlanets,
} from "../engine/atlasPlanets";

const acquireWorlds = () => prepareAtlasPlanets(ALL_WORLDS);
const releaseWorlds = () => {};
const worldsReady = () => atlasPlanetsReady(ALL_WORLDS);
import {
  WORLD_KEYS,
  WORLD_COLOR,
  WORLD_INFO,
  suggestWorld,
  type WorldKey,
} from "../worldKeys";

interface Props {
  value: string;
  onChange: (v: string) => void;
  /** text used for the "Otomatis" suggestion (title + summary + stack) */
  hintText?: string;
}

function Preview({ world, size = 96 }: { world: WorldKey; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const x = cv.getContext("2d")!;
    x.setTransform(2, 0, 0, 2, 0, 0);
    let raf = 0;
    const t0 = performance.now();
    const f = (now: number) => {
      x.clearRect(0, 0, size, size);
      drawPlanet(x, world, size / 2, size / 2, size * 0.2, (now - t0) / 1000);
      raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [world, size]);
  return (
    <canvas
      ref={ref}
      width={size * 2}
      height={size * 2}
      style={{ width: size, height: size, display: "block" }}
      aria-hidden="true"
    />
  );
}

export default function WorldPicker({ value, onChange, hintText = "" }: Props) {
  const [ready, setReady] = useState(worldsReady);
  useEffect(() => {
    void acquireWorlds().then(() => setReady(worldsReady()));
    return () => releaseWorlds();
  }, []);
  const suggested = suggestWorld(hintText);
  const options: Array<{
    key: string;
    title: string;
    desc: string;
    color: string;
    world: WorldKey;
  }> = [
    {
      key: "",
      title: "Otomatis",
      desc: `Dipilih dari judul/ringkasan${suggested ? ` → ${WORLD_INFO[suggested].title}` : ""}`,
      color: "#a8a59c",
      world: suggested ?? "core",
    },
    ...WORLD_KEYS.map((k) => ({
      key: k,
      title: WORLD_INFO[k].title,
      desc: WORLD_INFO[k].desc,
      color: WORLD_COLOR[k],
      world: k,
    })),
  ];
  return (
    <div className="asc-picker" role="radiogroup" aria-label="Jenis planet">
      {options.map((o) => {
        const on = value === o.key;
        return (
          <button
            type="button"
            key={o.key || "auto"}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.key)}
            className={`asc-pick${on ? " on" : ""}`}
            style={{ ["--c" as string]: o.color }}
          >
            <div className="asc-pick-cv">
              <Preview world={o.world} />
            </div>
            <b>{o.title}</b>
            <span>{o.desc}</span>
          </button>
        );
      })}
      {!ready && <p className="asc-pick-note">Memuat preview…</p>}
    </div>
  );
}
