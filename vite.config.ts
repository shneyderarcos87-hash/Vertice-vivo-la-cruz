import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'logo-preview.png',
          'screenshot-wide.jpg',
          'screenshot-mobile.jpg',
        ],
        manifest: {
          id: '/',
          name: 'Vértice Vivo — La Cruz, Nariño',
          short_name: 'VérticeVivo',
          description:
            'Plataforma comunitaria de comercio, movilidad, servicios y oportunidades para La Cruz, Nariño.',
          theme_color: '#16b84e',
          background_color: '#0d3b20',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          lang: 'es-CO',
          categories: ['shopping', 'social', 'lifestyle'],
          prefer_related_applications: false,
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          screenshots: [
            {
              src: '/screenshot-wide.jpg',
              sizes: '1376x768',
              type: 'image/jpeg',
              form_factor: 'wide',
              label: 'Inicio de Vértice Vivo en computadora',
            },
            {
              src: '/screenshot-mobile.jpg',
              sizes: '768x1376',
              type: 'image/jpeg',
              form_factor: 'narrow',
              label: 'Servicios de Vértice Vivo en celular',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          navigateFallback: '/index.html',
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
          globIgnores: ['**/assets/aistudio/iglesia.png_a9fdf3d9.png'],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/aistudio\/.*\.(?:png|jpg|jpeg|webp)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'vv-media-cache',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Guard Vite 8's @vite/client ws.send() against undefined socket when
      // HMR WebSockets are blocked/disabled in the preview proxy.
      {
        name: 'safe-vite-client-ws-send',
        apply: 'serve',
        transform(code: string, id: string) {
          const normalized = id.replace(/\\/g, '/');
          if (
            normalized.includes('vite/dist/client/client.mjs') ||
            normalized.endsWith('/@vite/client')
          ) {
            return {
              code: code.replace(
                'ws.send(JSON.stringify(data));',
                'if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));'
              ),
              map: null,
            };
          }
          return null;
        },
      },
      // Serve Word (.docx) files with explicit OOXML MIME type and attachment header
      // so direct navigation triggers an immediate download instead of an unknown stream.
      {
        name: 'serve-docx-download',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const rawUrl = (req.url || '').split('?')[0];
            const lower = rawUrl.toLowerCase();
            const isDocx = lower.endsWith('.docx');
            const isTxt = lower.endsWith('.txt');
            if (!isDocx && !isTxt) {
              return next();
            }
            const safeRel = path.normalize(rawUrl).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
            const filePath = path.resolve(__dirname, 'public', safeRel);
            if (!filePath.startsWith(path.resolve(__dirname, 'public')) || !fs.existsSync(filePath)) {
              return next();
            }
            const filename = path.basename(filePath);
            res.setHeader(
              'Content-Type',
              isDocx
                ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                : 'text/plain; charset=utf-8'
            );
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.setHeader('Cache-Control', 'no-cache');
            return fs.createReadStream(filePath).pipe(res);
          });
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
