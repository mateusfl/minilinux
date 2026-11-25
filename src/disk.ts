// O disco de dados do Debian (/caso-data.ext4, label kwdata) com persistência
// no navegador: lido sob demanda por Range requests, com as escritas do aluno
// salvas em um overlay copy-on-write no IndexedDB.
// Se a imagem mudar (outro build no deploy), o SDK descarta o overlay antigo.
import { openHttpDisk, resetHttpDisk, type CowDisk } from "unkernel/web";

const DATA_URL = "/caso-data.ext4";
const STORE_NAME = "mini-linux:debian-caso";

export interface CasoDisk {
  disk: CowDisk;
  /** As mudanças são salvas no navegador. */
  persistent: boolean;
  /** Motivo quando não há persistência. */
  notice?: string;
  /** Esta aba é a dona do disco salvo (pode apagá-lo). */
  owner: boolean;
}

/**
 * Só uma aba por vez pode escrever no disco salvo (duas o corromperiam):
 * Web Locks em contextos seguros (https, localhost); senão uma sondagem por
 * BroadcastChannel (http puro na rede).
 */
function acquireLock(): Promise<boolean> {
  const key = `${STORE_NAME}:lock`;
  if (navigator.locks?.request) {
    return new Promise((resolve) => {
      navigator.locks
        .request(key, { ifAvailable: true }, (lock) => {
          resolve(!!lock);
          return lock ? new Promise<void>(() => {}) : undefined;
        })
        .catch(() => resolve(probeLock(key)));
    });
  }
  return probeLock(key);
}

async function probeLock(key: string): Promise<boolean> {
  if (typeof BroadcastChannel !== "function") return true;
  const ch = new BroadcastChannel(key);
  let held = false;
  let taken = false;
  ch.onmessage = (e: MessageEvent) => {
    if (e.data === "held") taken = true;
    else if (e.data === "probe" && held) ch.postMessage("held");
  };
  ch.postMessage("probe");
  await new Promise((r) => setTimeout(r, 300));
  if (taken) {
    ch.close();
    return false;
  }
  held = true;
  return true;
}

export async function openCasoDisk(): Promise<CasoDisk> {
  const memory = async (notice: string, owner: boolean): Promise<CasoDisk> => ({
    disk: await openHttpDisk(DATA_URL, { persist: false }),
    persistent: false,
    notice,
    owner,
  });

  if (typeof indexedDB === "undefined") return memory("este navegador não tem IndexedDB", false);
  if (!(await acquireLock())) return memory("aberto em outra aba: as mudanças desta não são salvas", false);

  void navigator.storage?.persist?.().catch(() => {});

  try {
    const disk = await openHttpDisk(DATA_URL, {
      name: STORE_NAME,
      onError: (e) => console.error("[disco] falha ao salvar:", e),
    });
    return { disk, persistent: true, owner: true };
  } catch (e) {
    console.error("[disco] sem persistência:", e);
    return memory("o navegador recusou o IndexedDB: as mudanças não são salvas", true);
  }
}

/** Para de salvar e apaga o disco salvo no navegador. */
export async function resetCasoDisk(d: CasoDisk | null) {
  if (d) {
    d.disk.detach();
    await d.disk.saving?.catch(() => {});
    await d.disk.store?.close?.();
  }
  await resetHttpDisk(STORE_NAME);
}
