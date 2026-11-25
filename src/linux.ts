// Ponte entre o kernel (unkernel 0.2.0 / Debian 13 arm64), o terminal (wterm),
// o compositor Wayland (wland) e o gerenciador de janelas (wm.ts).
import "@wterm/dom/src/terminal.css";
import { WTerm } from "@wterm/dom";
import { checkSupport, createKernel, type BootProgress, type KernelInstance } from "unkernel/web";
import { openCasoDisk, resetCasoDisk, type CasoDisk } from "./disk.ts";
import {
  attachWayland,
  blurWayland,
  closeWaylandWindow,
  focusWayland,
  requestWaylandResize,
  syncWaylandPosition,
  syncWaylandState,
} from "./wayland.ts";
import { focusWindow, setWmHooks, type Win } from "./wm.ts";

export type Phase = "idle" | "download" | "compile" | "boot" | "running" | "stopped" | "error";

export interface LinuxState {
  phase: Phase;
  detail: string;
  memoryMiB: number;
  uptimeMs: number;
  persistent: boolean | null;
  diskNotice: string;
  canReset: boolean;
  waylandActive: boolean;
  unsupported: string[] | null;
}

export interface NativeApp {
  id: string;
  name: string;
  subtitle: string;
  protocol: "Wayland" | "Xwayland";
  command: string;
}

/** Apps Linux nativos pré-instalados na imagem (sem gerenciador de arquivos). */
export const NATIVE_APPS: NativeApp[] = [
  {
    id: "galculator",
    name: "Calculadora",
    subtitle: "galculator · GTK 3 nativo",
    protocol: "Wayland",
    command: "galculator",
  },
  {
    id: "l3afpad",
    name: "Bloco de notas",
    subtitle: "l3afpad · editor gráfico GTK 3",
    protocol: "Wayland",
    command: "l3afpad",
  },
  {
    id: "foot",
    name: "Foot",
    subtitle: "foot · terminal Linux nativo",
    protocol: "Wayland",
    command: "foot",
  },
  {
    id: "x11",
    name: "Sessão X11 (Xorg)",
    subtitle: "x11-demo · twm, xterm, xclock, xeyes",
    protocol: "Xwayland",
    command: "x11-demo",
  },
];

let state: LinuxState = {
  phase: "idle",
  detail: "",
  memoryMiB: 0,
  uptimeMs: 0,
  persistent: null,
  diskNotice: "",
  canReset: false,
  waylandActive: false,
  unsupported: null,
};
const listeners = new Set<() => void>();

function set(patch: Partial<LinuxState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export const linuxStore = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

let vm: KernelInstance | null = null;
let term: WTerm | null = null;
let casoDisk: CasoDisk | null = null;
let stopWayland: (() => void) | null = null;
let started = false;
let restarting = false;

/** Manda bytes para o console principal do guest. */
export const send = (data: string | Uint8Array) => vm?.write(data);

export function focusTerminal() {
  blurWayland();
  term?.focus();
}

export function blurTerminal() {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.closest(".term")) {
    active.blur();
  }
}

/** Conecta eventos do WM unificado ao terminal e ao wland. */
setWmHooks({
  onFocus(win: Win | null) {
    if (!win) {
      blurWayland();
      blurTerminal();
      return;
    }
    if (win.kind === "terminal") {
      focusTerminal();
    } else if (win.wlConn !== undefined && win.wlSurface !== undefined) {
      blurTerminal();
      focusWayland(win.wlConn, win.wlSurface);
    }
  },
  onMove(win) {
    syncWaylandPosition(win);
  },
  onResize(win, w, h) {
    if (win.kind === "wayland") requestWaylandResize(win, w, h);
  },
  onStateChange(win) {
    if (win.kind === "wayland") syncWaylandState(win);
  },
  onClose(win) {
    if (win.kind === "wayland") closeWaylandWindow(win);
  },
});

const sync = () => (vm && state.phase === "running" ? vm.sync({ timeout: 3000 }) : Promise.resolve(true));

export async function restart() {
  if (restarting) return;
  restarting = true;
  set({ detail: "salvando o disco" });
  await sync().catch(() => {});
  location.reload();
}

export async function restartClean() {
  if (restarting || !state.canReset) return;
  restarting = true;
  await resetCasoDisk(casoDisk);
  location.reload();
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") void sync();
});
addEventListener("pagehide", () => void sync());

/**
 * Abre um aplicativo Linux nativo em segundo plano dentro do Debian,
 * usando o canal kwtty (sem poluir o terminal principal do aluno).
 */
export async function launchNativeApp(app: NativeApp) {
  if (!vm || state.phase !== "running") return;
  try {
    const proc = await vm.spawn(
      "/bin/sh",
      ["-c", `. /etc/profile.d/kw-wayland.sh 2>/dev/null || true; exec ${app.command} </dev/null >/dev/null 2>&1`],
      {
        pty: false,
        user: "root",
        cwd: "/root",
        env: {
          HOME: "/root",
          USER: "root",
          LANG: "C.UTF-8",
          PATH: "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
          XDG_RUNTIME_DIR: "/run/user/0",
          WAYLAND_DISPLAY: "wayland-0",
          XDG_SESSION_TYPE: "wayland",
          GDK_BACKEND: "wayland,x11",
          QT_QPA_PLATFORM: "wayland;xcb",
          SDL_VIDEODRIVER: "wayland,x11",
          SDL_VIDEO_WAYLAND_PREFER_LIBDECOR: "1",
          ADW_DEBUG_COLOR_SCHEME: "prefer-dark",
        },
      },
    );
    void proc.stdin.close().catch(() => {});
    void proc.stdout.cancel().catch(() => {});
    void proc.stderr.cancel().catch(() => {});
  } catch (e) {
    console.error(`[app] falha ao abrir ${app.command}:`, e);
  }
}

function onProgress(p: BootProgress) {
  if (p.stage === "download") {
    const pct = p.total ? Math.round((p.loaded / p.total) * 100) : 0;
    set({ phase: "download", detail: `${pct}%` });
  } else if (p.stage === "compile" || p.stage === "compiled") {
    set({ phase: "compile", detail: "" });
  } else if (p.stage === "memory") {
    set({ phase: "boot", detail: `${p.mib} MiB`, memoryMiB: p.mib });
  } else if (p.stage === "instantiate" || p.stage === "start") {
    set({ phase: "boot", detail: "" });
  }
}

// Linha de comando do kernel:
// - quiet: sem logs de boot no console
// - kw.user=root: inicia como root (preserva o Caso da Mansão Valença)
// - kw.wayland=1: sobe o relay wlandr no boot (conecta só quando o 1º app abre)
const CMDLINE = "console=hvc0 quiet kw.user=root kw.wayland=1";

export async function boot(el: HTMLElement) {
  if (started) return;
  started = true;

  term = new WTerm(el, {
    scrollbackLines: 5000,
    cursorBlink: true,
    onData: (d) => send(d.replaceAll("\x0f", "\x0f\x0f")),
    onBinary: (d) => send(d),
    onResize: (cols, rows) => vm?.resize(cols, rows),
  });
  await term.init();
  focusWindow("terminal");

  try {
    const support = await checkSupport();
    if (!support.ok) {
      set({ phase: "error", detail: "Navegador sem suporte", unsupported: support.problems });
      return;
    }

    casoDisk = await openCasoDisk();
    set({ persistent: casoDisk.persistent, diskNotice: casoDisk.notice ?? "", canReset: casoDisk.owner });
    if (casoDisk.notice) term.write(`\x1b[33m[disco] ${casoDisk.notice}\x1b[0m\r\n`);

    vm = await createKernel({
      kernel: "/unkernel.wasm",
      distro: "/debian.erofs",
      disks: [casoDisk.disk],
      cmdline: CMDLINE,
      shm: true,
      consoleSize: { cols: term.cols, rows: term.rows },
      onOutput: (bytes) => term?.write(bytes),
      onProgress,
    });

    (globalThis as { vm?: KernelInstance }).vm = vm;
    stopWayland = attachWayland(vm, (connected) => set({ waylandActive: connected }));
    set({ phase: "running", detail: "", memoryMiB: vm.memoryMiB });

    const timer = setInterval(() => set({ uptimeMs: vm?.stats().uptimeMs ?? 0 }), 1000);
    const exit = await vm.exited;
    clearInterval(timer);
    stopWayland?.();
    stopWayland = null;
    set({ phase: "stopped", detail: `${exit.kind} (${exit.code})`, waylandActive: false });
    term.write(`\r\n\x1b[2m[o kernel parou: ${exit.reason || exit.kind}]\x1b[0m\r\n`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    set({ phase: "error", detail: msg });
    term.write(`\r\n\x1b[31m${msg}\x1b[0m\r\n`);
  }
}
