import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Some hosts show the preview in a locked-down frame, where only plain scripts and stylesheets load. */
const plainFiles: Plugin = {
  name: 'plain-files',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => html.replace('type="module" crossorigin', 'defer').replace(' crossorigin', ''),
  },
}

/** Builds the click-through preview into dist-demo, with its fonts and pictures inside the stylesheet. */
export default defineConfig({
  root: import.meta.dirname,
  base: './',
  plugins: [react(), plainFiles],
  build: {
    outDir: '../dist-demo',
    emptyOutDir: true,
    assetsInlineLimit: 200_000,
    cssCodeSplit: false,
    rolldownOptions: {
      // Vite's loader for the organiser area mentions import.meta, but never needs it in a single file.
      checks: { emptyImportMeta: false },
      output: { format: 'iife', codeSplitting: false, entryFileNames: 'preview.js', assetFileNames: 'preview[extname]' },
    },
  },
})
