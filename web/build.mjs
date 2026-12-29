import { encoderBuild } from './encoder-build.mjs'
import {studioBuild} from './studio-build.mjs'
import { audioBuild } from './audio-build.mjs'
import { launchPages } from './launch.mjs'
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
    plugins: [audioBuild, studioBuild, encoderBuild],
    entryPoints: { 'master-worklet': 'web/master-worklet.mjs', app: 'web/app.ts', worker: 'web/worker.ts' },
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
    const gainLabels = language.lang === 'ko'
      ? {gainHelp:'타임라인의 노란 점을 끌어 조절하세요. 대화 감지는 키프레임이 없는 배경음에만 적용됩니다.',detectVoice:'본편 대화 감지 · 25%로 낮추기',gainTime:'클립 시작부터(초)',gainLevel:'기본 음량 대비(%)',gainSave:'추가·갱신'}
      : {gainHelp:'Drag yellow points on the timeline. Dialogue detection requires background audio without keyframes.',detectVoice:'Detect dialogue · duck to 25%',gainTime:'Seconds into clip',gainLevel:'% of clip volume',gainSave:'Add / update'}
    const values = { ...gainLabels, localePath: path, syncHidden: hasSync ? '' : 'hidden', ...texts[language.lang].page, ...language }
    const page = template.replace(/{{(\w+)}}/g, (_, name) => {
      if (!(name in values)) throw new Error(`There is no text for ${name} in ${language.lang}.`)
      return values[name]
    })
    mkdirSync(`${FOLDER}/${path}`, { recursive: true })
    writeFileSync(`${FOLDER}/${path}index.html`, page)
  }
  for (const name of ['style.css', 'icon.svg', 'example.mp4']) copyFileSync(here(name), `${FOLDER}/${name}`)
  launchPages(FOLDER)
  notices(FOLDER, hasSync ? sync : undefined)
  appendFileSync(FOLDER+'/THIRD-PARTY.txt','\nThree.js\n'+readFileSync('node_modules/three/LICENSE','utf8'))
  appendFileSync(FOLDER+'/THIRD-PARTY.txt','\nfflate\n'+readFileSync('node_modules/fflate/LICENSE','utf8'))
})
