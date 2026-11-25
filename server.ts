import index from "./index.html";

// O kernel vem pronto no pacote npm `unkernel`. Servimos o arquivo numa rota
// explícita em vez de depender do bundler do Bun emitir o asset referenciado
// por `new URL(..., import.meta.url)` no SDK. (O Alpine embutido nele não é
// usado: o boot é do disco do Ubuntu abaixo.)
const kernel = Bun.file(Bun.resolveSync("unkernel/alpine.wasm", import.meta.dir));
const kernelRaw = await kernel.bytes();
const kernelGzip = Bun.gzipSync(kernelRaw);
const kernelEtag = `"${kernel.size.toString(16)}-${kernel.lastModified.toString(16)}"`;

// O disco do Ubuntu, gerado por `bun run build:disk` (ubuntu/build.sh).
const diskPath = new URL("./vendor/ubuntu.ext4", import.meta.url);
if (!(await Bun.file(diskPath).exists())) {
  console.error("vendor/ubuntu.ext4 não existe: rode `bun run build:disk` antes.");
  process.exit(1);
}

/** Confere se o cabeçalho If-None-Match do navegador bate com o ETag atual. */
function etagMatches(header: string | null, etag: string) {
  if (!header) return false;
  return header.split(",").some((t) => t.trim().replace(/^W\//, "") === etag);
}

/**
 * Serve o kernel WebAssembly já comprimido em gzip (de ~11 MB para ~6,5 MB) e
 * responde 304 quando o navegador já tem esta versão em cache.
 */
function serveKernel(req: Request) {
  const baseHeaders = {
    "content-type": "application/wasm",
    etag: kernelEtag,
    "cache-control": "public, max-age=86400",
    vary: "accept-encoding",
  };
  if (etagMatches(req.headers.get("if-none-match"), kernelEtag)) {
    return new Response(null, { status: 304, headers: baseHeaders });
  }
  const acceptsGzip = /\bgzip\b/i.test(req.headers.get("accept-encoding") ?? "");
  if (acceptsGzip) {
    return new Response(kernelGzip, {
      headers: {
        ...baseHeaders,
        "content-encoding": "gzip",
        // O SDK do unkernel lê x-decoded-length para exibir a % do download mesmo com gzip.
        "x-decoded-length": String(kernelRaw.byteLength),
      },
    });
  }
  return new Response(kernelRaw, { headers: baseHeaders });
}

/**
 * O SDK lê o disco sob demanda, em pedaços, com Range requests (só os blocos
 * que o guest toca são baixados): responde 206 com o trecho pedido, ou 304 se
 * o navegador já tem esse trecho desta mesma imagem em cache.
 */
function serveDisk(req: Request) {
  // Lido a cada pedido: um `build:disk` com o servidor no ar troca o arquivo.
  const disk = Bun.file(diskPath);
  // O navegador guarda as mudanças do aluno como um overlay sobre ESTA imagem;
  // o ETag a identifica, e o SDK descarta o overlay quando ele muda.
  const etag = `"${disk.size.toString(16)}-${disk.lastModified.toString(16)}"`;
  const headers = { "accept-ranges": "bytes", etag, "cache-control": "no-cache" };
  if (etagMatches(req.headers.get("if-none-match"), etag)) {
    return new Response(null, { status: 304, headers });
  }
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!m) return new Response(disk, { headers });
  const start = Number(m[1]);
  const end = Math.min(m[2] ? Number(m[2]) : disk.size - 1, disk.size - 1);
  if (start > end) {
    return new Response(null, { status: 416, headers: { ...headers, "content-range": `bytes */${disk.size}` } });
  }
  return new Response(disk.slice(start, end + 1), {
    status: 206,
    headers: { ...headers, "content-range": `bytes ${start}-${end}/${disk.size}` },
  });
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  // Em produção (NODE_ENV=production, o Dockerfile) o Bun empacota e
  // minifica o frontend uma vez na subida; em dev, a cada pedido.
  development: process.env.NODE_ENV === "production" ? false : { hmr: false, console: true },
  routes: {
    "/": index,
    "/unkernel.wasm": serveKernel,
    "/ubuntu.ext4": serveDisk,
  },
});

console.log(`mini-linux em ${server.url}`);
