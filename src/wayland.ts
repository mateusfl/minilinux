// Ponte entre o relay Wayland dentro do Debian (wlandr, via vsock porta 1023 e
// memória compartilhada /dev/kwshm) e o compositor wland na página.
//
// Carregamento sob demanda: wland/client e /wland.wasm só são baixados quando
// o primeiro app gráfico Wayland conecta ao relay.
import type { KernelHandle, ShmFile, VsockConnection } from "unkernel/web";
import type { HandleSource, InteractiveEvent, PointerPress, ViewWindow, Wland } from "wland/client";
import {
  addWindow,
  contentOrigin,
  contentSize,
  focusWindow,
  getWindow,
  moveWindow,
  patchWindow,
  removeWindow,
  resizeWindow,
  TITLEBAR_H,
  type Win,
} from "./wm.ts";

export const WAYLAND_PORT = 1023;

let containerEl: HTMLElement | null = null;
let current: Wland | null = null;
let dragCleanup: (() => void) | null = null;

/** Registra o elemento #wl-desktop (output do compositor Wayland). */
export function setWaylandContainer(el: HTMLElement | null) {
  containerEl = el;
}

/** Adapta o /dev/kwshm do unkernel como HandleSource para o wland. */
function createShmBuffers(vm: KernelHandle): HandleSource<ShmFile> {
  return {
    open(h) {
      if (h.kind !== "kwshm") throw new Error(`buffer inesperado: ${h.kind}`);
      return vm.shm!.openId(h.id);
    },
    view(file, offset, length) {
      return file.inPlace ? file.views(offset, length) : null;
    },
    read(file, offset, dst) {
      if (file.inPlace) {
        dst.set(file.readSync(offset, dst.length));
        return;
      }
      return file.read(offset, dst.length).then((src) => dst.set(src));
    },
    readv(file, reads) {
      if (file.inPlace) {
        for (const r of reads) r.dst.set(file.readSync(r.offset, r.dst.length));
        return;
      }
      return Promise.all(
        reads.map(async (r) => r.dst.set(await file.read(r.offset, r.dst.length))),
      ).then(() => {});
    },
    close(file) {
      file.close();
    },
  };
}

function appBadge(appId: string): string {
  if (/xwayland/i.test(appId)) return "Xwayland";
  return "Wayland";
}

function friendlyTitle(win: ViewWindow): string {
  const t = win.title?.trim();
  if (t && t !== win.key) return t;
  if (/xwayland/i.test(win.appId)) return "Sessão X11 (Xwayland)";
  if (win.appId) return win.appId;
  return "Janela Wayland";
}

/** Inicia arrasto/redimensionamento quando o próprio app Wayland pede (CSD / Alt+drag). */
function startInteractiveDrag(wl: Wland, ev: InteractiveEvent, press: PointerPress): boolean {
  const key = `c${ev.conn}s${ev.surface}`;
  const win = getWindow(key);
  if (!win) return false;

  focusWindow(key);
  const grab = wl.input.grab(press.pointerId);
  dragCleanup?.();

  const startX = press.clientX;
  const startY = press.clientY;
  const orig = { x: win.x, y: win.y, w: win.w, h: win.h };
  const isResize = ev.type === "resize";
  const edge = isResize ? ev.edges : 0;

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== press.pointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!isResize) {
      moveWindow(key, orig.x + dx, orig.y + dy);
      return;
    }
    let { x, y, w, h } = orig;
    if (edge & 1) {
      y += dy;
      h -= dy;
    }
    if (edge & 2) h += dy;
    if (edge & 4) {
      x += dx;
      w -= dx;
    }
    if (edge & 8) w += dx;
    resizeWindow(key, x, y, w, h);
  };

  const stop = (e?: PointerEvent) => {
    if (e && e.pointerId !== press.pointerId) return;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", stop);
    window.removeEventListener("pointercancel", stop);
    grab.end();
    dragCleanup = null;
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", stop);
  window.addEventListener("pointercancel", stop);
  dragCleanup = () => stop();
  return true;
}

/** Sincroniza foco, posição, tamanho e fechamento do WM -> wland. */
export function focusWayland(conn: number, surface: number) {
  if (!current) return;
  current.view.raise(conn, surface);
  current.input.focus(conn, surface);
}

export function blurWayland() {
  current?.input.blur();
}

export function syncWaylandPosition(win: Win) {
  if (!current || win.kind !== "wayland" || win.wlConn === undefined || win.wlSurface === undefined) return;
  const o = contentOrigin(win);
  current.engine.setWindowPosition(win.wlConn, win.wlSurface, o.x, o.y);
}

export function requestWaylandResize(win: Win, w: number, h: number) {
  if (!current || win.kind !== "wayland" || win.wlConn === undefined || win.wlSurface === undefined) return;
  current.engine.requestResize(win.wlConn, win.wlSurface, Math.round(w), Math.round(h));
}

export function syncWaylandState(win: Win) {
  if (!current || win.kind !== "wayland" || win.wlConn === undefined || win.wlSurface === undefined) return;
  current.engine.setVisible(win.wlConn, win.wlSurface, !win.minimized);
  const viewWin = current.view.window(win.wlConn, win.wlSurface);
  if (viewWin && viewWin.maximized !== win.maximized) {
    current.wm.setMaximized(win.wlConn, win.wlSurface, win.maximized);
  }
  if (win.maximized) {
    const cs = contentSize(win);
    current.engine.requestResize(win.wlConn, win.wlSurface, cs.w, cs.h);
  }
}

export function closeWaylandWindow(win: Win) {
  if (!current || win.kind !== "wayland" || win.wlConn === undefined || win.wlSurface === undefined) return;
  current.engine.close(win.wlConn, win.wlSurface);
}

/**
 * Escuta conexões do wlandr na porta vsock 1023 e sobe o compositor Wayland
 * assim que o primeiro app gráfico abrir.
 */
export function attachWayland(vm: KernelHandle, onStatus?: (connected: boolean) => void): (() => void) | null {
  if (!vm.vsock || !vm.shm) return null;

  const listener = vm.vsock.listen(WAYLAND_PORT);
  let stopped = false;
  let loading = false;
  let mine: Wland | null = null;
  let pending: VsockConnection | null = null;
  let idle = null as ((c: VsockConnection | null) => void) | null;
  const gone = new WeakSet<VsockConnection>();

  const take = (): Promise<VsockConnection | null> => {
    const c = pending;
    pending = null;
    if (c && !gone.has(c)) return Promise.resolve(c);
    if (stopped) return Promise.resolve(null);
    return new Promise((r) => {
      idle = r;
    });
  };

  const streamSource: AsyncIterable<VsockConnection> & { close(): void } = {
    [Symbol.asyncIterator]: () => ({
      next: async (): Promise<IteratorResult<VsockConnection>> => {
        const c = await take();
        return c ? { value: c, done: false } : { value: undefined, done: true };
      },
    }),
    close: () => listener.close(),
  };

  const syncWindowFromView = (vw: ViewWindow) => {
    const existing = getWindow(vw.key);
    if (!existing) return;
    const chromeH = vw.decorated ? TITLEBAR_H : 0;
    const rectW = Math.round(vw.element.offsetWidth || parseFloat(vw.element.style.width) || 0);
    const rectH = Math.round(vw.element.offsetHeight || parseFloat(vw.element.style.height) || 0);
    patchWindow(vw.key, {
      title: friendlyTitle(vw),
      appId: vw.appId,
      badge: appBadge(vw.appId),
      decorated: vw.decorated,
      minW: Math.max(200, vw.minW || 0),
      minH: Math.max(120, (vw.minH || 0) + chromeH),
      ...(!existing.maximized && rectW > 0 && rectH > 0 ? { w: rectW, h: rectH + chromeH } : {}),
    });
  };

  const load = async (first: VsockConnection) => {
    loading = true;
    pending = first;
    const W = await import("wland/client");
    if (stopped) return;
    if (!containerEl) throw new Error("container Wayland ausente");

    const started = await W.createWland({
      container: containerEl,
      wasm: "/wland.wasm",
      link: W.createStreamLink(streamSource),
      buffers: createShmBuffers(vm),
      decorations: "server",
      autoFocus: false,
      manageDisplay: false,
      clipboard: true,
      dnd: false,
      mount(vw) {
        const chromeH = vw.decorated ? TITLEBAR_H : 0;
        const initW = Math.max(240, Math.round(parseFloat(vw.element.style.width) || 480));
        const initH = Math.max(160, Math.round(parseFloat(vw.element.style.height) || 340)) + chromeH;
        // Posição interna do elemento fica controlada pelo nosso frame.
        vw.element.style.position = "relative";
        vw.element.style.left = "0px";
        vw.element.style.top = "0px";
        addWindow({
          id: vw.key,
          kind: "wayland",
          title: friendlyTitle(vw),
          badge: appBadge(vw.appId),
          appId: vw.appId,
          w: initW,
          h: initH,
          minW: Math.max(200, vw.minW || 0),
          minH: Math.max(120, (vw.minH || 0) + chromeH),
          decorated: vw.decorated,
          wlElement: vw.element,
          wlConn: vw.conn,
          wlSurface: vw.surface,
        });
      },
      unmount(vw) {
        vw.element.remove();
        removeWindow(vw.key);
      },
      interactive(ev, press) {
        return mine ? startInteractiveDrag(mine, ev, press) : false;
      },
      onWindowsChange() {
        if (!mine) return;
        for (const vw of mine.view.windows()) syncWindowFromView(vw);
      },
      onEvent(ev) {
        if (stopped) return;
        if (ev.type === "open") {
          onStatus?.(true);
        } else if (ev.type === "close") {
          onStatus?.(false);
        } else if (ev.type === "commit" && mine) {
          const vw = mine.view.window(ev.conn, ev.surface);
          if (vw) syncWindowFromView(vw);
        }
      },
    });

    if (stopped) {
      started.dispose();
    } else {
      mine = started;
      current = started;
      // Garante sincronia caso alguma janela já tenha sido mapeada durante a subida.
      for (const vw of started.view.windows()) {
        const w = getWindow(vw.key);
        if (w) syncWaylandPosition(w);
      }
    }
    loading = false;
  };

  void (async () => {
    for (;;) {
      const c = await listener.accept();
      if (!c || stopped) return;
      void c.closed.then(() => gone.add(c));
      if (idle) {
        const r = idle;
        idle = null;
        r(c);
      } else if (!mine && !loading) {
        load(c).catch((e) => {
          loading = false;
          pending = null;
          c.reset();
          console.error("[wayland] falha ao carregar wland:", e);
        });
      } else if (pending && gone.has(pending)) {
        pending = c;
      } else {
        c.reset();
      }
    }
  })();

  return () => {
    if (stopped) return;
    stopped = true;
    dragCleanup?.();
    listener.close();
    const r = idle;
    idle = null;
    r?.(null);
    pending = null;
    if (mine) {
      mine.dispose();
      if (current === mine) current = null;
      mine = null;
    }
    onStatus?.(false);
  };
}
