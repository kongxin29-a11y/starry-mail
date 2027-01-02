import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  build: {
    outDir: resolve(__dirname, '../worker/dist'),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'icons-vendor';
          }
          if (
            id.includes('src/components/SettingsWorkspace') ||
            id.includes('src/components/AuditLogsPanel')
          ) {
            return 'settings-workspace';
          }
          return undefined;
        }
      }
    }
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8788',
      '/ws': {
        target: 'ws://127.0.0.1:8788',
        ws: true
      }
    }
  }
});
