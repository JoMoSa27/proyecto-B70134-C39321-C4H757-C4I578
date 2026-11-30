import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/** Nombre del repositorio: GitHub Pages publica el sitio bajo esta ruta. */
const REPOSITORY_BASE = '/proyecto-B70134-C39321-C4H757-C4I578/';

/** Páginas del sitio; cada una es un punto de entrada del build. */
const PAGES = ['index', 'lobby', 'juego', 'eliminado', 'resultados', 'faqs', 'about'];

/**
 * Convierte el nombre de una página en la ruta absoluta de su HTML.
 * @param page Nombre de la página sin extensión.
 * @returns Ruta absoluta del archivo HTML dentro de docs/.
 */
function pagePath(page: string): string {
  return fileURLToPath(new URL(`./docs/${page}.html`, import.meta.url));
}

/**
 * Vite inserta los scripts generados dentro del <head>. La entrega pide
 * que el comportamiento se cargue al final del documento, así que este
 * plugin mueve los <script type="module"> justo antes de </body>.
 * @returns Plugin de Vite que solo actúa al compilar.
 */
function moveModuleScriptsToBodyEnd(): Plugin {
  return {
    name: 'move-module-scripts-to-body-end',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const scripts = html.match(/<script type="module"[^>]*><\/script>/g) ?? [];
        const withoutScripts = scripts.reduce((page, script) => page.replace(script, ''), html);
        return withoutScripts.replace('</body>', `${scripts.join('\n')}\n</body>`);
      },
    },
  };
}

export default defineConfig(({ command }) => ({
  root: 'docs',
  base: command === 'build' ? REPOSITORY_BASE : '/',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: {
      input: Object.fromEntries(PAGES.map((page) => [page, pagePath(page)])),
    },
  },
  plugins: [moveModuleScriptsToBodyEnd()],
}));
