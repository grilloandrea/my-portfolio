import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = join(ROOT, 'dist');
const OUT = join(DIST, 'licenses');
const NOTICES = join(ROOT, 'THIRD_PARTY_NOTICES.md');
const LICENSE_PATTERN = /^(LICENSE|LICENCE|COPYING|OFL)([-._].*)?$/i;

function sanitizePackageName(name) {
  return name.replace(/^@/, '').replace(/[\\/]/g, '-');
}

function findLicenseFiles(packageDir) {
  return readdirSync(packageDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && LICENSE_PATTERN.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

function main() {
  if (!existsSync(join(DIST, 'index.html'))) {
    throw new Error('Build di produzione assente in dist/: esegui prima "npm run build".');
  }
  if (!existsSync(NOTICES)) {
    throw new Error('THIRD_PARTY_NOTICES.md non trovato nella radice del progetto.');
  }

  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const directDependencies = [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.devDependencies ?? {}),
  ].sort();

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  copyFileSync(NOTICES, join(OUT, 'THIRD_PARTY_NOTICES.md'));

  const copied = [];
  for (const name of directDependencies) {
    const packageDir = join(ROOT, 'node_modules', ...name.split('/'));
    if (!existsSync(packageDir)) {
      throw new Error(`Pacchetto non installato: ${name}`);
    }
    const licenseFiles = findLicenseFiles(packageDir);
    if (licenseFiles.length === 0) {
      throw new Error(`Nessun file di licenza trovato per ${name} in ${packageDir}`);
    }
    const safeName = sanitizePackageName(name);
    for (const file of licenseFiles) {
      const targetName = licenseFiles.length === 1 ? `${safeName}.txt` : `${safeName}-${file}`;
      copyFileSync(join(packageDir, file), join(OUT, targetName));
      copied.push(targetName);
    }
  }

  console.log(
    `Licenze copiate in dist/licenses: THIRD_PARTY_NOTICES.md + ${copied.length} file (${directDependencies.length} dipendenze dirette).`,
  );
}

main();
