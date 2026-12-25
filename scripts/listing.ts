import { readFile } from 'node:fs/promises';
import { codeToHtml } from 'shiki';

const QUERY = '?listing';

/**
 * `import listing from './File.ts?listing'`: a file without its imports, as text and as colored HTML.
 *
 * The colors are made while the site is built and come with the code. MDC needs the payload of the page or its
 * highlighting endpoint for them, and shows plain text without a word when a browser gets neither.
 */
export function listings() {
  return {
    name: 'listings',
    enforce: 'pre' as const,
    async load(this: { addWatchFile: (file: string) => void }, id: string) {
      if (!id.endsWith(QUERY)) return;
      const file = id.slice(0, -QUERY.length);
      this.addWatchFile(file);
      const source = await readFile(file, 'utf8');
      const code = source.replace(/^(?:import [^;]*;\s*)+/, '').trimEnd();
      const html = await codeToHtml(code, { lang: 'ts', theme: 'material-theme-palenight' });
      return `export default ${JSON.stringify({ code, html })};`;
    },
  };
}
