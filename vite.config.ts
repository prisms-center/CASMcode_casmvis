import {defineConfig} from 'vite'
import {dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import react from '@vitejs/plugin-react'


const __dirname = dirname(fileURLToPath(import.meta.url))

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000, // Change this to your desired port number
  },
  root: resolve(__dirname, 'src'), // Set the root to the src directory
  envDir: __dirname, // Load .env files from the project root (not src/)
  build: {
    rollupOptions: {
      input: {
        casm_main: resolve(__dirname, 'src/index.html'),
      },
    },
  },
})

