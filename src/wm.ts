// Gerenciador de janelas minimalista: unifica a janela do Terminal (wterm) e
// as janelas Wayland reais (wland) no mesmo empilhamento (z-index) e foco.

export type WinKind = "terminal" | "wayland";

export interface Win {
  id: string;
  kind: WinKind;
  title: string;
  /** Protocolo/origem exibido na barra (ex.: "Wayland", "Xwayland"). */
  badge?: string;
  appId?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW: number;
  minH: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
  /** true: nossa barra de título; false: o próprio app desenha sua barra (CSD). */
  decorated: boolean;
  /** Elemento DOM da janela Wayland, montado dentro do frame. */
  wlElement?: HTMLElement;
  wlConn?: number;
  wlSurface?: number;
}

export interface WmState {
  windows: Win[];
  activeId: string | null;
}

export interface WmHooks {
  onFocus?: (win: Win | null) => void;
  onMove?: (win: Win) => void;
  onResize?: (win: Win, w: number, h: number) => void;
  onStateChange?: (win: Win) => void;
  onClose?: (win: Win) => void;
}

export const TITLEBAR_H = 32;

let topZ = 10;
let cascade = 0;
let stageSize = { width: 1200, height: 720 };
let hooks: WmHooks = {};

let state: WmState = {
  windows: [
    {
      id: "terminal",
      kind: "terminal",
      title: "Terminal",
      x: 48,
      y: 28,
      w: 1080,
      h: 640,
      minW: 360,
      minH: 220,
      z: ++topZ,
      minimized: false,
      maximized: false,
      decorated: true,
    },
  ],
  activeId: "terminal",
};

const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function update(next: WmState) {
  state = next;
  emit();
}

export const wmStore = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function setWmHooks(next: WmHooks) {
  hooks = next;
}

/** Atualiza o tamanho conhecido da área de trabalho e ajusta o terminal inicial. */
let initializedStage = false;
export function setStageSize(width: number, height: number) {
  if (width < 100 || height < 100) return;
  stageSize = { width, height };
  if (!initializedStage) {
    initializedStage = true;
    const padX = width < 760 ? 0 : Math.min(48, Math.round(width * 0.05));
    const padY = width < 760 ? 0 : Math.min(28, Math.round(height * 0.04));
    const w = Math.max(360, width - padX * 2);
    const h = Math.max(240, height - padY * 2);
    patchWindow("terminal", {
      x: padX,
      y: padY,
      w,
      h,
      maximized: width < 760,
    });
  }
}

export function getStageSize() {
  return stageSize;
}

export function getWindow(id: string): Win | undefined {
  return state.windows.find((w) => w.id === id);
}

/** Posição da área útil (conteúdo) de uma janela relativa ao stage. */
export function contentOrigin(win: Win): { x: number; y: number } {
  if (win.maximized) {
    return { x: 0, y: win.decorated ? TITLEBAR_H : 0 };
  }
  return { x: win.x, y: win.y + (win.decorated ? TITLEBAR_H : 0) };
}

/** Tamanho disponível para o conteúdo da janela. */
export function contentSize(win: Win): { w: number; h: number } {
  const chromeH = win.decorated ? TITLEBAR_H : 0;
  if (win.maximized) {
    return { w: Math.max(100, stageSize.width), h: Math.max(80, stageSize.height - chromeH) };
  }
  return { w: Math.max(100, win.w), h: Math.max(80, win.h - chromeH) };
}

export function addWindow(partial: Omit<Win, "z" | "x" | "y" | "minimized" | "maximized"> & { x?: number; y?: number }) {
  const step = (cascade++ % 6) * 28;
  const maxX = Math.max(16, stageSize.width - partial.w - 16);
  const maxY = Math.max(16, stageSize.height - partial.h - 16);
  const x = partial.x ?? Math.min(84 + step, maxX);
  const y = partial.y ?? Math.min(48 + step, maxY);

  const win: Win = {
    ...partial,
    x,
    y,
    z: ++topZ,
    minimized: false,
    maximized: false,
  };
  update({
    windows: [...state.windows.filter((w) => w.id !== win.id), win],
    activeId: win.id,
  });
  hooks.onMove?.(win);
  hooks.onFocus?.(win);
  return win;
}

export function removeWindow(id: string) {
  const remaining = state.windows.filter((w) => w.id !== id);
  let nextActive = state.activeId;
  if (nextActive === id) {
    const visible = remaining.filter((w) => !w.minimized).sort((a, b) => b.z - a.z);
    nextActive = visible[0]?.id ?? null;
  }
  update({ windows: remaining, activeId: nextActive });
  hooks.onFocus?.(remaining.find((w) => w.id === nextActive) ?? null);
}

export function patchWindow(id: string, patch: Partial<Win>) {
  let changed = false;
  const windows = state.windows.map((w) => {
    if (w.id !== id) return w;
    changed = true;
    return { ...w, ...patch };
  });
  if (!changed) return;
  update({ ...state, windows });
}

export function focusWindow(id: string) {
  const target = getWindow(id);
  if (!target) return;
  const wasMinimized = target.minimized;
  const z = ++topZ;
  const windows = state.windows.map((w) => (w.id === id ? { ...w, z, minimized: false } : w));
  update({ windows, activeId: id });
  const updated = windows.find((w) => w.id === id)!;
  if (wasMinimized) hooks.onStateChange?.(updated);
  hooks.onFocus?.(updated);
}

export function blurAllWindows() {
  if (state.activeId === null) return;
  update({ ...state, activeId: null });
  hooks.onFocus?.(null);
}

export function minimizeWindow(id: string) {
  const target = getWindow(id);
  if (!target || target.minimized) return;
  const windows = state.windows.map((w) => (w.id === id ? { ...w, minimized: true } : w));
  const next = windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0] ?? null;
  update({ windows, activeId: next?.id ?? null });
  hooks.onStateChange?.(windows.find((w) => w.id === id)!);
  hooks.onFocus?.(next);
}

export function toggleMaximizeWindow(id: string) {
  const target = getWindow(id);
  if (!target) return;
  const maximized = !target.maximized;
  const z = ++topZ;
  const windows = state.windows.map((w) => (w.id === id ? { ...w, maximized, minimized: false, z } : w));
  update({ windows, activeId: id });
  const updated = windows.find((w) => w.id === id)!;
  hooks.onStateChange?.(updated);
  hooks.onMove?.(updated);
  hooks.onFocus?.(updated);
}

export function moveWindow(id: string, x: number, y: number) {
  const target = getWindow(id);
  if (!target) return;
  const clampedX = Math.max(-target.w + 80, Math.min(stageSize.width - 80, Math.round(x)));
  const clampedY = Math.max(0, Math.min(stageSize.height - 36, Math.round(y)));
  patchWindow(id, { x: clampedX, y: clampedY, maximized: false });
  const updated = getWindow(id);
  if (updated) hooks.onMove?.(updated);
}

export function resizeWindow(id: string, x: number, y: number, w: number, h: number) {
  const target = getWindow(id);
  if (!target) return;
  const nextW = Math.max(target.minW, Math.round(w));
  const nextH = Math.max(target.minH, Math.round(h));
  const nextX = Math.round(x);
  const nextY = Math.max(0, Math.round(y));
  patchWindow(id, { x: nextX, y: nextY, w: nextW, h: nextH, maximized: false });
  const updated = getWindow(id);
  if (updated) {
    const cs = contentSize(updated);
    hooks.onMove?.(updated);
    hooks.onResize?.(updated, cs.w, cs.h);
  }
}

export function closeWindow(id: string) {
  const target = getWindow(id);
  if (!target) return;
  if (target.kind === "terminal") {
    // O terminal principal não fecha o guest: apenas minimiza.
    minimizeWindow(id);
    return;
  }
  hooks.onClose?.(target);
}
