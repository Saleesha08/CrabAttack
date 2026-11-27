/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // api mode with no VITE_API_BASE_URL: /api goes through this proxy to the Game Engine API (override with CA_ENGINE_URL).
  const proxy =
    env.VITE_GAME_MODE === 'api' && !env.VITE_API_BASE_URL
      ? { '/api': { target: process.env.CA_ENGINE_URL ?? 'http://localhost:5003', changeOrigin: true } }
      : undefined;

  return {
    // Relative asset paths so the build can be served from any folder or host.
    base: './',
    plugins: [react()],
    // 5173 belongs to another app on this machine.
    server: { port: 5181, strictPort: false, proxy },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
