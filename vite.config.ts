import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Keeps light-dark() as it is. Rewritten for older browsers, it ignores the Light/Dark button.
  build: { cssTarget: 'chrome123' },
  base: './', plugins: [react()],
})
