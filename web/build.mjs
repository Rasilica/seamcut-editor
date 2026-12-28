// Builds the page in English and Korean: node web/build.mjs [folder]
import { build } from 'esbuild'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { generate } from './output.mjs'
import { notices } from './notices.mjs'
import { texts } from './text.ts'

const LANGUAGES = [
  { lang: 'en', path: '', root: '', otherLang: 'ko', otherName: '한국어', otherPath: 'ko/' },
  { lang: 'ko', path: 'ko/', root: '../', otherLang: 'en', otherName: 'English', otherPath: '../' },
]

const here = name => new URL(name, import.meta.url)
await generate(process.argv[2] ?? 'site', 'editor', async FOLDER => {
  await build({
    entryPoints: { app: 'web/app.ts', worker: 'web/worker.ts' },
    bundle: true, splitting: true, minify: true, format: 'esm', target: 'es2022', outdir: FOLDER,
  })
  const sync = existsSync('vendor/resubsync/web/resubsync.wasm') ? 'vendor/resubsync/web' : '../resubsync/web'
  const hasSync = existsSync(`${sync}/resubsync.wasm`)
  if (hasSync) {
    mkdirSync(`${FOLDER}/resubsync`)
    for (const file of ['film.js', 'worker.js', 'engine.js', 'resubsync.wasm']) {
      copyFileSync(`${sync}/${file}`, `${FOLDER}/resubsync/${file}`)
    }
  }
  const template = readFileSync(here('index.html'), 'utf8')
  for (const { path, ...language } of LANGUAGES) {
    const values = { syncHidden: hasSync ? '' : 'hidden', ...texts[language.lang].page, ...language }
    const page = template.replace(/{{(\w+)}}/g, (_, name) => {
      if (!(name in values)) throw new Error(`There is no text for ${name} in ${language.lang}.`)
      return values[name]
    })
    mkdirSync(`${FOLDER}/${path}`, { recursive: true })
    writeFileSync(`${FOLDER}/${path}index.html`, page)
  }
  for (const name of ['style.css', 'icon.svg', 'example.mp4']) copyFileSync(here(name), `${FOLDER}/${name}`)
  notices(FOLDER, hasSync ? sync : undefined)
  appendFileSync(FOLDER+'/THIRD-PARTY.txt','\nThree.js\n'+readFileSync('node_modules/three/LICENSE','utf8'))
  appendFileSync(FOLDER+'/THIRD-PARTY.txt','\nfflate\n'+readFileSync('node_modules/fflate/LICENSE','utf8'))
})
