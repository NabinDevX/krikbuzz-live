import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { defineConfig } from 'vite'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
export default defineConfig(() => {
  const envDir = new URL('../../', import.meta.url).pathname
  return {
    plugins: [
      tailwind(),
      {
        name: 'offline-scorecard',
        apply: 'build',
        writeBundle(options, bundle) {
          const assets = Object.keys(bundle)
            .filter((name) => name.startsWith('assets/'))
            .map((name) => '/' + name)
          const revision = createHash('sha256')
            .update(JSON.stringify(assets))
            .digest('hex')
            .slice(0, 12)
          const source = readFileSync(
            new URL('./public/sw.js', import.meta.url),
            'utf8',
          )
          writeFileSync(
            join(options.dir!, 'sw.js'),
            source
              .replace('__REVISION__', revision)
              .replace(
                "'__BUILD_ASSETS__'",
                JSON.stringify(assets).slice(1, -1),
              ),
          )
        },
      },
    ],
    envDir,
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': { target: 'http://localhost:4000', changeOrigin: true },
        '/ws': {
          target: 'http://localhost:4000',
          changeOrigin: true,
          ws: true,
        },
      },
    },
  }
})
