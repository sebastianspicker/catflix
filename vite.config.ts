import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, runnerImport, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const root = realpathSync(fileURLToPath(new URL('.', import.meta.url)));
const packageVersion = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

// Testers quote this stamp in bug reports. A copy without its own Git history reports "unknown", also
// when it lies inside another project's checkout.
function buildCommit(): string {
  try {
    const git = (command: string): string => execSync(`git ${command}`, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (resolve(git('rev-parse --show-toplevel')) !== resolve(root)) return 'unknown';
    const commit = git('rev-parse --short HEAD');
    const modified = git('status --porcelain --untracked-files=no') !== '';
    return modified ? `${commit}-modified` : commit;
  } catch {
    return 'unknown';
  }
}

// The catalogue validates its authored scenes when the module loads. Load it once during the build, and
// compare every recorded checksum with its file, so bad scene data or a swapped picture fails
// `npm run build` instead of reaching the site.
const validateCatalogue: Plugin = {
  name: 'catflix-validate-catalogue',
  apply: 'build',
  async buildStart() {
    const { module } = await runnerImport<typeof import('./src/catalogue/model/catalogue')>(resolve(root, 'src/catalogue/model/catalogue.ts'), { configFile: false, logLevel: 'warn' });
    for (const asset of module.listContentManifests().flatMap((manifest) => manifest.assets)) {
      const file = resolve(root, asset.source.startsWith('/') ? `public${asset.source}` : asset.source);
      const checksum = createHash('sha256').update(readFileSync(file)).digest('hex');
      if (checksum !== asset.checksum) throw new Error(`Checksum of ${asset.assetId} does not match ${asset.source}.`);
    }
  },
};

export default defineConfig({
  plugins: [react(), validateCatalogue],
  define: { __CATFLIX_VERSION__: JSON.stringify(packageVersion), __CATFLIX_COMMIT__: JSON.stringify(buildCommit()) },
  // The bundled libraries ask for their licence texts to travel with them.
  build: { license: { fileName: 'licenses.md' } },
  server: { host: '127.0.0.1', port: 4173 },
  preview: { host: '127.0.0.1', port: 4173 },
});
