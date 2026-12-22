"use client";

import { useRef, useState, type PointerEvent } from "react";
import type { IslandWorld } from "@/lib/island/world";

/** 虛擬搖桿：只在觸控裝置顯示；推得越遠走得越快 */
export function Joystick({ world }: { world: IslandWorld }) {
  const [touch] = useState(() => matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0);
  const pointer = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  if (!touch) return null;

  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointer.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const max = rect.width * 0.31;
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const k = Math.min(1, max / (Math.hypot(dx, dy) || 1));
    setKnob({ x: dx * k, y: dy * k });
    world.setJoystick((dx * k) / max, (-dy * k) / max);
  };
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    world.setJoystick(0, 0);
  };

  return (
    <div
      aria-hidden
      className="absolute bottom-7 left-5 z-20 grid size-28 touch-none place-items-center rounded-full border border-white/50 bg-white/35 select-none"
      onPointerDown={(e) => {
        if (pointer.current !== null) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="size-12 rounded-full bg-accent shadow-card" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
