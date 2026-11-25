import index from "./index.html";

// O kernel Linux WebAssembly e o compositor Wayland (wland) vêm prontos no
// node_modules. Servimos ambos em rotas explícitas com gzip e ETag.
const kernel = Bun.file(Bun.resolveSync("unkernel/unkernel.wasm", import.meta.dir));
const kernelRaw = await kernel.bytes();
const kernelGzip = Bun.gzipSync(kernelRaw);
const kernelEtag = `"${kernel.size.toString(16)}-${kernel.lastModified.toString(16)}"`;

const wland = Bun.file(Bun.resolveSync("wland/wland.wasm", import.meta.dir));
const wlandRaw = await wland.bytes();
const wlandGzip = Bun.gzipSync(wlandRaw);
const wlandEtag = `"${wland.size.toString(16)}-${wland.lastModified.toString(16)}"`;

// Imagem base do Debian 13 (erofs read-only) e disco de dados do minicurso
// (ext4 com overlay de pacotes + Mansão Valença), gerados por `bun run build:disk`.
const distroPath = new URL("./vendor/debian.erofs", import.meta.url);
const dataPath = new URL("./vendor/caso-data.ext4", import.meta.url);
for (const [label, path] of [
  ["vendor/debian.erofs", distroPath],
  ["vendor/caso-data.ext4", dataPath],
] as const) {
  if (!(await Bun.file(path).exists())) {
    console.error(`${label} não existe: rode \`bun run build:disk\` antes.`);
    process.exit(1);
  }
}

/** Confere se o cabeçalho If-None-Match do navegador bate com o ETag atual. */
function etagMatches(header: string | null, etag: string) {
  if (!header) return false;
  return header.split(",").some((t) => t.trim().replace(/^W\//, "") === etag);
}

/** Serve um binário WebAssembly em cache com gzip e ETag. */
function serveWasm(raw: Uint8Array<ArrayBuffer>, gzip: Uint8Array<ArrayBuffer>, etag: string) {
  return (req: Request) => {
    const baseHeaders = {
      "content-type": "application/wasm",
      etag,
      "cache-control": "public, max-age=86400",
      vary: "accept-encoding",
    };
    if (etagMatches(req.headers.get("if-none-match"), etag)) {
      return new Response(null, { status: 304, headers: baseHeaders });
    }
    const acceptsGzip = /\bgzip\b/i.test(req.headers.get("accept-encoding") ?? "");
    if (acceptsGzip) {
      return new Response(gzip, {
        headers: {
          ...baseHeaders,
          "content-encoding": "gzip",
          "x-decoded-length": String(raw.byteLength),
        },
      });
    }
    return new Response(raw, { headers: baseHeaders });
  };
}

/**
 * Serve uma imagem de disco sob demanda com Range requests (206) e ETag (304):
 * o navegador baixa apenas os blocos que o guest efetivamente lê.
 */
function serveDisk(path: URL, cacheControl: string) {
  return (req: Request) => {
    const disk = Bun.file(path);
    const etag = `"${disk.size.toString(16)}-${disk.lastModified.toString(16)}"`;
    const headers = { "accept-ranges": "bytes", etag, "cache-control": cacheControl };
    if (etagMatches(req.headers.get("if-none-match"), etag)) {
      return new Response(null, { status: 304, headers });
    }
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get("range") ?? "");
    if (!m) return new Response(disk, { headers });
    const start = Number(m[1]);
    const end = Math.min(m[2] ? Number(m[2]) : disk.size - 1, disk.size - 1);
    if (start > end) {
      return new Response(null, {
        status: 416,
        headers: { ...headers, "content-range": `bytes */${disk.size}` },
      });
    }
    return new Response(disk.slice(start, end + 1), {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${disk.size}` },
    });
  };
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  development: process.env.NODE_ENV === "production" ? false : { hmr: false, console: true },
  routes: {
    "/": index,
    "/unkernel.wasm": serveWasm(kernelRaw, kernelGzip, kernelEtag),
    "/wland.wasm": serveWasm(wlandRaw, wlandGzip, wlandEtag),
    "/debian.erofs": serveDisk(distroPath, "public, max-age=86400"),
    "/caso-data.ext4": serveDisk(dataPath, "no-cache"),
  },
});

console.log(`mini-linux (Debian + Wayland) em ${server.url}`);
