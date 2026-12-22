import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const SRC = fileURLToPath(new URL('../../../anatomy-packs/', import.meta.url));

/**
 * Depo kökündeki `anatomy-packs/*.khpack` dosyalarını uygulamayla birlikte paketler. Bundle listesine
 * girmezler: service worker onları kurulumda değil, ilk kullanımda önbelleğe alır.
 */
export function anatomyPacksPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'kh-anatomy-packs',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use('/anatomy-packs', (req, res, next) => {
        const file = join(SRC, basename((req.url ?? '').split('?')[0]!));
        if (!file.endsWith('.khpack') || !existsSync(file)) return next();
        res.setHeader('Content-Type', 'application/octet-stream');
        createReadStream(file).pipe(res);
      });
    },
    writeBundle() {
      const out = join(outDir, 'anatomy-packs');
      mkdirSync(out, { recursive: true });
      for (const f of readdirSync(SRC)) if (f.endsWith('.khpack')) copyFileSync(join(SRC, f), join(out, f));
    },
  };
}
