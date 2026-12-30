import netlify from '@netlify/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** The live security policy would block Vite's own development scripts. */
const relaxPolicyInDev: Plugin = {
  name: 'relax-policy-in-dev',
  configureServer(server) {
    server.middlewares.use((_request, response, next) => {
      response.removeHeader('Content-Security-Policy')
      next()
    })
  },
}

/** Link previews need a full address for their picture. Netlify gives the site's own when it builds. */
const sharePicture: Plugin = {
  name: 'share-picture',
  transformIndexHtml: () => {
    const site = (process.env.URL ?? '').replace(/^http:/, 'https:')
    return [{ tag: 'meta', attrs: { property: 'og:image', content: `${site}/share.jpg` }, injectTo: 'head' }]
  },
}

export default defineConfig(({ mode, command }) => {
  // Local functions read the same variables Netlify provides on the live site.
  if (command === 'serve') Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
  return {
    plugins: [react(), netlify(), relaxPolicyInDev, sharePicture],
    build: { assetsInlineLimit: 0 },
  }
})
