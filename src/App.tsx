import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Cheatsheet } from "./Cheatsheet.tsx";
import {
  boot,
  focusTerminal,
  launchNativeApp,
  linuxStore,
  NATIVE_APPS,
  restart,
  restartClean,
  type Phase,
} from "./linux.ts";
import { setWaylandContainer } from "./wayland.ts";
import { WindowFrame } from "./WindowFrame.tsx";
import { blurAllWindows, focusWindow, minimizeWindow, setStageSize, wmStore } from "./wm.ts";

const PHASE_LABEL: Record<Phase, string> = {
  idle: "Iniciando",
  download: "Baixando kernel",
  compile: "Compilando",
  boot: "Dando boot",
  running: "Rodando",
  stopped: "Desligado",
  error: "Erro",
};

function formatUptime(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return m ? `${m}m${String(s % 60).padStart(2, "0")}s` : `${s}s`;
}

const COLA_KEY = "mini-linux:cola";
const lerCola = () => {
  try {
    return localStorage.getItem(COLA_KEY) === "1";
  } catch {
    return false;
  }
};
const salvarCola = (aberta: boolean) => {
  try {
    localStorage.setItem(COLA_KEY, aberta ? "1" : "0");
  } catch {}
};

export function App() {
  const stageRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<HTMLDivElement>(null);
  const [cola, setCola] = useState(lerCola);
  const s = useSyncExternalStore(linuxStore.subscribe, linuxStore.get);
  const wm = useSyncExternalStore(wmStore.subscribe, wmStore.get);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => setStageSize(el.clientWidth, el.clientHeight);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (termRef.current) void boot(termRef.current);
  }, []);

  const toggleCola = (aberta = !cola) => {
    setCola(aberta);
    salvarCola(aberta);
    if (!aberta) {
      focusWindow("terminal");
      focusTerminal();
    }
  };

  return (
    <div className="app">
      <div className="workspace">
        <main
          ref={stageRef}
          className="stage"
          onPointerDown={(e) => {
            if (e.target === stageRef.current) blurAllWindows();
          }}
        >
          {wm.windows.map((win) => (
            <WindowFrame key={win.id} win={win} active={wm.activeId === win.id}>
              {win.kind === "terminal" && <div ref={termRef} className="term" />}
            </WindowFrame>
          ))}
          {/* Output do compositor Wayland (sink de teclado, cursor e popups). */}
          <div id="wl-desktop" ref={setWaylandContainer} className="wl-output" />
          {s.unsupported && <UnsupportedNotice problems={s.unsupported} />}
        </main>
        {cola && <Cheatsheet onClose={() => toggleCola(false)} />}
      </div>
      <Bar cola={cola} onToggleCola={() => toggleCola()} />
    </div>
  );
}

function UnsupportedNotice({ problems }: { problems: string[] }) {
  return (
    <div className="unsupported" role="alert">
      <div className="unsupported-card">
        <h2>Navegador sem suporte ao mini-linux</h2>
        <p>
          Este ambiente roda um Debian real em WebAssembly e precisa de um recurso recente do navegador (<b>JSPI</b>).
        </p>
        <p>
          Abra esta página em um navegador atualizado: <b>Google Chrome</b> ou <b>Microsoft Edge</b> (137+),{" "}
          <b>Firefox</b> (153+) ou <b>Safari</b> (27+).
        </p>
        <p className="unsupported-detail">Detalhes técnicos: {problems.join(" · ")}</p>
      </div>
    </div>
  );
}

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);
const AppsIcon = () => (
  <Icon>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </Icon>
);
const RestartIcon = () => (
  <Icon>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </Icon>
);
const ChevronIcon = () => (
  <Icon>
    <path d="m6 15 6-6 6 6" />
  </Icon>
);
const BookIcon = () => (
  <Icon>
    <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
    <path d="M4 19V5M8 7h7M8 11h5" />
  </Icon>
);
const TrashIcon = () => (
  <Icon>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </Icon>
);

function Bar({ cola, onToggleCola }: { cola: boolean; onToggleCola: () => void }) {
  const s = useSyncExternalStore(linuxStore.subscribe, linuxStore.get);
  const wm = useSyncExternalStore(wmStore.subscribe, wmStore.get);
  const running = s.phase === "running";

  return (
    <footer className="bar">
      <div className="brand">
        <span className="faint">❯</span>
        <b>mini-linux</b>
        <span className="tag">Debian 13</span>
      </div>

      <span className={`status ${s.phase}`} title={s.detail || PHASE_LABEL[s.phase]}>
        <span className="dot" />
        {PHASE_LABEL[s.phase]}
        {s.detail && s.phase !== "running" ? ` · ${s.detail}` : ""}
      </span>

      {running && (
        <span className="info">
          <span title="Tempo desde o boot do kernel">up {formatUptime(s.uptimeMs)}</span>
          <span title="Memória do sistema">{s.memoryMiB} MiB</span>
        </span>
      )}

      {/* Lista de janelas abertas (Terminal + janelas Wayland reais). */}
      <nav className="taskbar" aria-label="Janelas abertas">
        {wm.windows.map((win) => {
          const isActive = wm.activeId === win.id && !win.minimized;
          return (
            <button
              key={win.id}
              type="button"
              className={`task ${isActive ? "active" : ""} ${win.minimized ? "minimized" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (isActive ? minimizeWindow(win.id) : focusWindow(win.id))}
              title={win.title}
            >
              <span className="task-title">{win.title}</span>
              {win.badge && <span className="task-badge">{win.badge}</span>}
            </button>
          );
        })}
      </nav>

      <div className="actions">
        <AppsMenu disabled={!running} />
        <button
          type="button"
          className="btn"
          title="Mostrar ou esconder a cola de comandos"
          aria-pressed={cola}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onToggleCola}
        >
          <BookIcon />
          <span>Comandos</span>
        </button>
        <RestartMenu canReset={s.canReset} />
      </div>
    </footer>
  );
}

/** Menu de apps Linux nativos (Wayland e X11 via Xwayland), sem file manager. */
function AppsMenu({ disabled }: { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="menu-root" ref={root}>
      <button
        type="button"
        className="btn"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Abrir aplicativos nativos do Linux (Wayland / Xwayland)"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
      >
        <AppsIcon />
        <span>Apps</span>
        <ChevronIcon />
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-label">Apps Linux nativos</div>
          {NATIVE_APPS.map((app) => (
            <button
              key={app.id}
              type="button"
              role="menuitem"
              className="item"
              onClick={() => {
                setOpen(false);
                void launchNativeApp(app);
              }}
            >
              <span className="item-text">
                <span className="item-row">
                  <b>{app.name}</b>
                  <span className={`proto ${app.protocol.toLowerCase()}`}>{app.protocol}</span>
                </span>
                <small>{app.subtitle}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function RestartMenu({ canReset }: { canReset: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  function close() {
    setOpen(false);
    setConfirming(false);
  }

  return (
    <div className="menu-root" ref={root}>
      <button
        type="button"
        className="btn"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Reiniciar o sistema"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <RestartIcon />
        <span>Reiniciar</span>
        <ChevronIcon />
      </button>
      {open && (
        <div className="menu" role="menu">
          <button type="button" role="menuitem" className="item" onClick={() => void restart()}>
            <RestartIcon />
            <span className="item-text">
              <b>Reiniciar</b>
              <small>Mantém seus arquivos salvos no navegador</small>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={`item danger ${confirming ? "confirming" : ""}`}
            disabled={!canReset}
            title={canReset ? undefined : "O disco está aberto em outra aba"}
            onClick={() => (confirming ? void restartClean() : setConfirming(true))}
          >
            <TrashIcon />
            <span className="item-text">
              <b>{confirming ? "Clique de novo para apagar tudo" : "Reiniciar limpando o disco"}</b>
              <small>Apaga suas mudanças e volta ao sistema inicial</small>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
