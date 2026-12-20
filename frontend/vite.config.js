import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local dev: the frontend calls /api/* and /health on the same origin.
// Vite forwards them to the Express backend on 127.0.0.1:4000.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:4000',
      '/health': 'http://127.0.0.1:4000',
      // Use a regex so /src/* files are not sent to the backend.
      // A browser page load for /s/:token gets index.html (the React
      // ShareDownload page). The fetch inside that page does not ask for HTML,
      // so it is proxied to the backend download endpoint.
      '^/s/': {
        target: 'http://127.0.0.1:4000',
        bypass(req) {
          if ((req.headers.accept || '').includes('text/html')) {
            return '/index.html';
          }
          return undefined;
        },
      },
    },
  },
});
