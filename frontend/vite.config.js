import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // El contrato de estados vive en shared/ para backend y frontend.
    fs: { allow: ['..'] },
  },
  test: {
    environment: 'jsdom',
    coverage: {
      all: true,
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/**/*.test.{js,jsx}', 'src/main.jsx'],
      // Umbral de líneas exigido por la rúbrica EFT-E12 para esta capa.
      thresholds: {
        lines: 85,
      },
    },
  },
})
