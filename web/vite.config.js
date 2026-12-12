import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' lets the same build work on GitHub Pages (/repo-name/) or a custom domain
export default defineConfig({ plugins: [react()], base: './' })
