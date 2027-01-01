import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const root = fileURLToPath(new URL('.', import.meta.url));
const keyPath = `${root}.certs/localhost-key.pem`;
const certPath = `${root}.certs/localhost-cert.pem`;
// 本地 https 开发（后端 Origin 白名单只认 https://localhost:5173 与 https://127.0.0.1:5173）
const https =
  existsSync(keyPath) && existsSync(certPath)
    ? { key: readFileSync(keyPath), cert: readFileSync(certPath) }
    : undefined;

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    https,
  },
});
