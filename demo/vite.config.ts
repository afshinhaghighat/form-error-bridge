import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const src = (p: string) => fileURLToPath(new URL(`../src/${p}`, import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/form-error-bridge/',
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^form-error-bridge\/react-hook-form$/, replacement: src('react-hook-form/index.tsx') },
      { find: /^form-error-bridge$/, replacement: src('index.ts') },
    ],
  },
  build: { outDir: fileURLToPath(new URL('../demo-dist', import.meta.url)), emptyOutDir: true },
});
