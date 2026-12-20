import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1500 }, // heic2any is a lazy chunk, only loaded for HEIC
  server: {
    proxy: { '/api': 'http://localhost:5000' },
  },
});
