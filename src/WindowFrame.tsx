import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  closeWindow,
  focusWindow,
  minimizeWindow,
  moveWindow,
  resizeWindow,
  toggleMaximizeWindow,
  type Win,
} from "./wm.ts";

type ResizeDir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const RESIZE_HANDLES: ResizeDir[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

/** Moldura minimalista compartilhada pelo Terminal e pelas janelas Wayland. */
export function WindowFrame({
  win,
  active,
  children,
}: {
  win: Win;
  active: boolean;
  children?: ReactNode;
}) {
  const wlHostRef = useRef<HTMLDivElement>(null);

  // Monta o elemento DOM entregue pelo wland dentro do corpo da janela.
  useEffect(() => {
    const host = wlHostRef.current;
    const el = win.wlElement;
    if (win.kind !== "wayland" || !host || !el) return;
    if (el.parentElement !== host) {
      host.replaceChildren(el);
    }
  }, [win.kind, win.wlElement]);

  const startMove = (e: ReactPointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    focusWindow(win.id);
    if (win.maximized) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = win.x;
    const origY = win.y;

    const onMove = (ev: PointerEvent) => moveWindow(win.id, origX + (ev.clientX - startX), origY + (ev.clientY - startY));
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const startResize = (dir: ResizeDir) => (e: ReactPointerEvent) => {
    if (e.button !== 0 || win.maximized) return;
    e.preventDefault();
    e.stopPropagation();
    focusWindow(win.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { x: win.x, y: win.y, w: win.w, h: win.h };

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let { x, y, w, h } = orig;
      if (dir.includes("e")) w = orig.w + dx;
      if (dir.includes("s")) h = orig.h + dy;
      if (dir.includes("w")) {
        const clampedW = Math.max(win.minW, orig.w - dx);
        x = orig.x + (orig.w - clampedW);
        w = clampedW;
      }
      if (dir.includes("n")) {
        const clampedH = Math.max(win.minH, orig.h - dy);
        y = orig.y + (orig.h - clampedH);
        h = clampedH;
      }
      resizeWindow(win.id, x, y, w, h);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const style = win.maximized
    ? { left: 0, top: 0, width: "100%", height: "100%", zIndex: win.z }
    : { left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.z };

  return (
    <section
      className={`win ${win.kind} ${active ? "active" : ""} ${win.maximized ? "maximized" : ""} ${win.minimized ? "minimized" : ""} ${win.decorated ? "" : "csd"}`}
      style={style}
      data-win-id={win.id}
      aria-label={win.title}
      onPointerDownCapture={() => {
        if (!active) focusWindow(win.id);
      }}
    >
      {win.decorated && (
        <header
          className="win-bar"
          onPointerDown={startMove}
          onDoubleClick={() => toggleMaximizeWindow(win.id)}
        >
          <span className="win-title">
            {win.kind === "terminal" && <span className="win-prompt">&gt;_</span>}
            <span className="win-name">{win.title}</span>
            {win.badge && <span className="win-badge">{win.badge}</span>}
          </span>
          <div className="win-controls">
            <button
              type="button"
              className="win-btn"
              title="Minimizar"
              aria-label="Minimizar janela"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => minimizeWindow(win.id)}
            >
              −
            </button>
            <button
              type="button"
              className="win-btn"
              title={win.maximized ? "Restaurar" : "Maximizar"}
              aria-label={win.maximized ? "Restaurar janela" : "Maximizar janela"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleMaximizeWindow(win.id)}
            >
              {win.maximized ? "❐" : "□"}
            </button>
            {win.kind !== "terminal" && (
              <button
                type="button"
                className="win-btn close"
                title="Fechar"
                aria-label="Fechar janela"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => closeWindow(win.id)}
              >
                ×
              </button>
            )}
          </div>
        </header>
      )}

      <div className="win-body">
        {win.kind === "wayland" ? <div ref={wlHostRef} className="wl-slot" /> : children}
      </div>

      {!win.maximized &&
        win.decorated &&
        RESIZE_HANDLES.map((dir) => (
          <div key={dir} className={`win-resize ${dir}`} onPointerDown={startResize(dir)} />
        ))}
    </section>
  );
}
