import {defineConfig} from 'vite'
import {dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import react from '@vitejs/plugin-react'


const __dirname = dirname(fileURLToPath(import.meta.url))

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    server: {
        port: 3010, // Change this to your desired port number
    },
    root: resolve(__dirname, 'src'), // Set the root to the src directory
    build: {
        rollupOptions: {
            input: {
                casm_main: resolve(__dirname, 'src/index.html'),
            },
        },
    },
})

