import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import optimizeLocales from '@react-aria/optimize-locales-plugin'

const require = createRequire(import.meta.url)

// Two pages: the current editor (index.html) and the RFC-0005 beta
// (beta.html, served at beta.editor.bonkverse.io by server.js).
//
// The beta uses Bonkverse/ui. Its theme.js must run before the page paints
// so the saved theme (Bonkverse, Light or Dark) applies without a flash; a
// module import runs too late, so it is inlined into beta.html's <head>, as
// the replay site does.
function inlineTheme() {
  return {
    name: 'bonkverse-inline-theme',
    transformIndexHtml(html, ctx) {
      if (!ctx.filename.endsWith('beta.html')) return html
      // "</script" inside the file's own comments would end the tag early.
      const theme = readFileSync(require.resolve('@bonkverse/ui/theme.js'), 'utf8').replace(
        /<\/script/gi,
        '<\\/script'
      )
      return { html, tags: [{ tag: 'script', children: theme, injectTo: 'head-prepend' }] }
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    inlineTheme(),
    // React Aria ships UI strings for 30+ languages; the editor is English-only.
    { ...optimizeLocales.vite({ locales: ['en-US'] }), enforce: 'pre' },
  ],
  build: {
    rollupOptions: {
      input: { main: 'index.html', beta: 'beta.html' },
    },
  },
  server: {
    proxy: {
      "/api": {
        target: "https://bonkverse.io",
        changeOrigin: true,
      },
    },
  },
})
