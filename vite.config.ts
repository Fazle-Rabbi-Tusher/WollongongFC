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

/**
 * The banner in link previews, for example in Messenger. It needs a full address, and Netlify gives
 * the site's own when it builds. Without the size, Facebook leaves the banner out the first time a
 * link is sent. The size only counts if it comes after the picture.
 */
const sharePicture: Plugin = {
  name: 'share-picture',
  transformIndexHtml: () => {
    const site = (process.env.URL ?? '').replace(/^http:/, 'https:')
    const picture = {
      'og:image': `${site}/share.jpg`,
      'og:image:type': 'image/jpeg',
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': 'Wollongong Football Cup. 7-a-side football tournament.',
    }
    return Object.entries(picture).map(([property, content]) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' }))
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
