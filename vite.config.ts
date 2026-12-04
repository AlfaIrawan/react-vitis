import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readBuildMetadata, versionJsonPlugin } from './build-metadata.mjs'
import path from 'path'

const buildMetadata = readBuildMetadata(__dirname)

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_BUILD_LABEL__: JSON.stringify(buildMetadata.label),
  },
  plugins: [react(), versionJsonPlugin(buildMetadata)],
  server: {
    host: '0.0.0.0',
    port: 5182,
    strictPort: true,
    allowedHosts: ['localhost', '127.0.0.1', 'host.docker.internal'],
    proxy: {
      '/api/workspace-access-control': {
        target: 'http://localhost:8421',
        changeOrigin: true,
      },
      // Project & Folder API (python-project-service-fastapi di port 8500)
      '/api/project-service': {
        target: 'http://localhost:8500',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/project-service/, ''),
      },
      // Identity Lite (OIDC + WebAuthn) on :8430. OIDC lives at /oauth2/*, /webauthn/*;
      // REST admin/register keeps the /api/identity-lite/v1 prefix.
      '/api/identity-lite': {
        target: 'http://localhost:8430',
        changeOrigin: true,
        ws: true,
        rewrite: (p) =>
          p.startsWith('/api/identity-lite/v1')
            ? p
            : p.replace(/^\/api\/identity-lite/, ''),
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})


