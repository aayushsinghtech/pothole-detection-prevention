import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// Relative base: the same build runs on Vercel, on GitHub Pages under /repo/, or from any folder.
export default defineConfig({ base: './', plugins: [react()], worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
  server: { headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } }, preview: { headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } } })
