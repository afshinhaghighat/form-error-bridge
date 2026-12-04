#!/usr/bin/env node
/**
 * Install smoke test: pack the library, install the tarball into a brand-new
 * consumer project in a temp directory, then check that
 *   1. ESM `import` and CJS `require` both work for both entry points,
 *   2. the published types compile under `moduleResolution: "NodeNext"` and "Bundler",
 *   3. a real payload maps to the expected result.
 * Run with `npm run smoke` after `npm run build`.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const work = mkdtempSync(join(tmpdir(), 'feb-smoke-'));
console.log(`• packing ${pkg.name}@${pkg.version}`);
const tarball = JSON.parse(run(npm, ['pack', '--json', '--pack-destination', work], root))[0].filename;

try {
  const app = join(work, 'consumer');
  run('mkdir', ['-p', app]);
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: 'module' }, null, 2));
  console.log('• installing tarball + peers into a clean consumer');
  run(npm, ['install', '--no-audit', '--no-fund', '--silent', join(work, tarball), 'react', 'react-hook-form', 'typescript@5', '@types/react'], app);

  writeFileSync(
    join(app, 'esm.mjs'),
    `import { bridgeErrors, normalizePath } from 'form-error-bridge';
import { useFormErrorBridge, ErrorSummary, applyServerErrors } from 'form-error-bridge/react-hook-form';
const r = bridgeErrors({ type: 'about:blank', title: 'Invalid', status: 422, errors: [{ pointer: '/items/0/qty', detail: 'Too small' }] });
if (r.fields['items.0.qty']?.message !== 'Too small') throw new Error('ESM mapping failed');
if (normalizePath('items[0][qty]') !== 'items.0.qty') throw new Error('ESM normalizePath failed');
for (const fn of [useFormErrorBridge, ErrorSummary, applyServerErrors]) if (typeof fn !== 'function') throw new Error('ESM RHF export missing');
console.log('  ESM ok ->', JSON.stringify(r.summary));
`,
  );
  writeFileSync(
    join(app, 'cjs.cjs'),
    `const { bridgeErrors } = require('form-error-bridge');
const { useFormErrorBridge } = require('form-error-bridge/react-hook-form');
const r = bridgeErrors({ errors: { email: ['Taken'] } });
if (r.fields.email.message !== 'Taken' || typeof useFormErrorBridge !== 'function') throw new Error('CJS failed');
console.log('  CJS ok');
`,
  );
  writeFileSync(
    join(app, 'types.ts'),
    `import { bridgeErrors, type BridgeResult, type Adapter, defineAdapter } from 'form-error-bridge';
import { useFormErrorBridge, type FormErrorBridge } from 'form-error-bridge/react-hook-form';
const custom: Adapter = defineAdapter('x', () => true, () => [{ path: 'a', message: 'b' }]);
const r: BridgeResult = bridgeErrors({}, { adapters: [custom] });
const first: string | null = r.firstPath;
type Hook = typeof useFormErrorBridge;
declare const b: FormErrorBridge;
const props: { 'aria-invalid': true | undefined } = b.fieldProps('a');
export { first, props };
export type { Hook };
`,
  );

  run('node', ['esm.mjs'], app).split('\n').filter(Boolean).forEach((l) => console.log(l));
  run('node', ['cjs.cjs'], app).split('\n').filter(Boolean).forEach((l) => console.log(l));
  for (const resolution of ['NodeNext', 'Bundler']) {
    const module = resolution === 'NodeNext' ? 'NodeNext' : 'ESNext';
    run(join(app, 'node_modules', '.bin', 'tsc'), ['--noEmit', '--strict', '--skipLibCheck', 'false', '--module', module, '--moduleResolution', resolution, '--jsx', 'react-jsx', '--target', 'es2022', '--lib', 'es2022,dom', 'types.ts'], app);
    console.log(`  types ok (moduleResolution: ${resolution})`);
  }
  console.log('✔ smoke test passed');
} finally {
  rmSync(work, { recursive: true, force: true });
}
