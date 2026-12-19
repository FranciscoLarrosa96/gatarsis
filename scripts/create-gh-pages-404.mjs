import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const override = process.argv.find((arg) => arg.startsWith('--browser-dir='));
const browserDir = override
  ? resolve(override.slice('--browser-dir='.length))
  : join(root, 'dist', 'rescatadosTandil', 'browser');
const indexPath = join(browserDir, 'index.html');
const notFoundPath = join(browserDir, '404.html');

if (!existsSync(indexPath)) {
  throw new Error(`No se encontro ${indexPath}. Ejecuta primero el build de produccion.`);
}

copyFileSync(indexPath, notFoundPath);
console.log(`GitHub Pages fallback creado: ${notFoundPath}`);

if (process.argv.includes('--campaign')) {
  const noindex = readFileSync(indexPath, 'utf8')
    .replace(/<meta name="robots" content="[^"]*">/i, '<meta name="robots" content="noindex, nofollow">')
    .replace(/<link rel="canonical" href="[^"]*">/i, '');
  for (const route of ['corazones', 'corazones/retorno', 'admin/campana', 'admin/login']) {
    const directory = join(browserDir, route);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'index.html'), noindex);
  }
}
