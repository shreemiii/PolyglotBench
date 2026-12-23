import { useEffect, useMemo, useRef } from "react";

import { cannotRead, multiplier, times, TOKENIZERS, unread } from "../data/languages";
import type { Language } from "../data/languages";
import { arrange, GLYPHS, nearest, reach } from "../lib/star";

type StarProps = {
  languages: Language[];
  english: Language;
  tokenizer: number;
  selected: Language;
  onSelect: (language: Language) => void;
};

const RINGS = [1, 2, 4, 8, 16];
// One ramp from dark to light, so a brighter ray always means more tokens.
const RAMP = [[31, 122, 92], [111, 160, 98], [205, 165, 77], [240, 205, 120], [255, 243, 212]];

function shade(value: number): string {
  const at = Math.min(0.999, Math.max(0, value)) * (RAMP.length - 1);
  const from = RAMP[Math.floor(at)];
  const to = RAMP[Math.ceil(at)] ?? from;
  return `rgb(${from.map((part, i) => Math.round(part + (to[i] - part) * (at % 1))).join(",")})`;
}

export default function Star({ languages, english, tokenizer, selected, onSelect }: StarProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { rays, arcs } = useMemo(() => arrange(languages, english), [languages, english]);
  const state = useRef({ tokenizer, selected, onSelect, turn: -0.9, pointer: false, shown: [] as number[] });
  state.current.tokenizer = tokenizer;
  state.current.selected = selected;
  state.current.onSelect = onSelect;

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) {
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const live = state.current;
    live.shown = rays.map(() => (still ? 1 : 0.33));
    let size = 0;
    let frame = 0;
    let visible = true;
    let last = performance.now();

    const place = (angle: number, distance: number): [number, number] => [
      size / 2 + Math.cos(angle) * distance,
      size / 2 + Math.sin(angle) * distance,
    ];

    const draw = (now: number) => {
      const step = Math.min(50, now - last);
      last = now;
      const radius = size / 2 - size * 0.055;
      if (!live.pointer && !still) {
        live.turn += step * 0.000018;
      }
      context.clearRect(0, 0, size, size);

      context.lineWidth = 1;
      for (const ring of RINGS) {
        context.beginPath();
        context.arc(size / 2, size / 2, reach(ring) * radius, 0, Math.PI * 2);
        context.strokeStyle = ring === 1 ? "rgba(247,239,219,.75)" : "rgba(224,187,98,.16)";
        context.stroke();
      }

      const start = reach(1) * radius;
      let active = -1;
      rays.forEach((ray, index) => {
        const value = multiplier(ray.language, english, live.tokenizer);
        const goal = reach(value);
        live.shown[index] = still ? goal : live.shown[index] + (goal - live.shown[index]) * Math.min(1, step * 0.006);
        if (ray.language.id === live.selected.id) {
          active = index;
          return;
        }
        const angle = ray.angle + live.turn;
        const lost = cannotRead(ray.language, live.tokenizer);
        context.beginPath();
        context.moveTo(...place(angle, start));
        context.lineTo(...place(angle, live.shown[index] * radius));
        context.lineWidth = Math.max(1, ray.width * radius * 0.42);
        context.strokeStyle = lost ? "#ff8a6b" : shade((live.shown[index] - 0.44) / 0.42);
        context.globalAlpha = 0.92;
        context.setLineDash(lost ? [2, 3] : []);
        context.stroke();
      });
      context.setLineDash([]);
      context.globalAlpha = 1;

      if (active >= 0) {
        const angle = rays[active].angle + live.turn;
        const tip = live.shown[active] * radius;
        const glow = context.createLinearGradient(...place(angle, start), ...place(angle, Math.max(tip, start + 1)));
        glow.addColorStop(0, "#f7efdb");
        glow.addColorStop(1, "#ffd97a");
        context.save();
        context.shadowColor = "rgba(255,217,122,.9)";
        context.shadowBlur = 16;
        context.lineCap = "round";
        context.lineWidth = Math.max(4, size * 0.008);
        context.strokeStyle = glow;
        context.beginPath();
        context.moveTo(...place(angle, start));
        context.lineTo(...place(angle, tip));
        context.stroke();
        context.beginPath();
        context.arc(...place(angle, tip), Math.max(5, size * 0.011), 0, Math.PI * 2);
        context.fillStyle = "#fff6dc";
        context.fill();
        context.restore();
      }

      context.textAlign = "center";
      context.textBaseline = "middle";
      const script = rays[active]?.language.script;
      for (const arc of arcs) {
        const glyph = GLYPHS[arc.script];
        if (!glyph) {
          continue;
        }
        const chosen = arc.script === script;
        context.font = `${Math.round(size * (chosen ? 0.036 : 0.023))}px "Yeseva One", serif`;
        context.fillStyle = chosen ? "#ffd97a" : "rgba(247,239,219,.62)";
        context.fillText(glyph, ...place(arc.angle + live.turn, radius + size * 0.031));
      }
      if (visible && !still) {
        frame = requestAnimationFrame(draw);
      }
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };
    const resize = new ResizeObserver(([entry]) => {
      size = entry.contentRect.width;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      element.width = Math.round(size * ratio);
      element.height = Math.round(size * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      restart();
    });
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) {
        restart();
      }
    });
    resize.observe(element);
    watch.observe(element);
    element.addEventListener("star:redraw", restart);
    void document.fonts?.ready.then(restart);

    const under = (event: PointerEvent): Language | null => {
      const box = element.getBoundingClientRect();
      const x = event.clientX - box.left - box.width / 2;
      const y = event.clientY - box.top - box.height / 2;
      const distance = Math.hypot(x, y) / (box.width / 2);
      return distance < 0.36 || distance > 1 ? null : rays[nearest(rays, Math.atan2(y, x) - live.turn)].language;
    };
    const move = (event: PointerEvent) => {
      const language = under(event);
      live.pointer = language !== null;
      if (language && language.id !== live.selected.id) {
        live.onSelect(language);
      }
    };
    const leave = () => {
      live.pointer = false;
    };
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerdown", move);
    element.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      watch.disconnect();
      element.removeEventListener("star:redraw", restart);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerdown", move);
      element.removeEventListener("pointerleave", leave);
    };
  }, [rays, arcs, english]);

  // Without animation the picture is drawn only when something changes.
  useEffect(() => {
    canvas.current?.dispatchEvent(new Event("star:redraw"));
  }, [tokenizer, selected]);

  const value = multiplier(selected, english, tokenizer);
  const lost = cannotRead(selected, tokenizer);
  return (
    <figure className="star">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`A star with ${languages.length} rays, one for each translation. Longer rays need more tokens than English on ${TOKENIZERS[tokenizer].name}. The table further down holds the same numbers.`}
      />
      <figcaption>
        <strong>{selected.name}</strong>
        <b>{selected.id === english.id ? "1×" : times(value)}</b>
        <span className={lost ? "lost" : ""}>
          {lost ? `${Math.round(unread(selected, tokenizer) * 100)}% unreadable` : selected.id === english.id ? "the baseline" : "the tokens of English"}
        </span>
      </figcaption>
    </figure>
  );
}
