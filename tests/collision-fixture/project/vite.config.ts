import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// cacheDir: the test borrows the demo's node_modules; keep Vite's cache out of it.
export default defineConfig({ plugins: [react()], cacheDir: '.vite-cache' })
