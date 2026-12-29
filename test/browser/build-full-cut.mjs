// node test/browser/build-full-cut.mjs > /tmp/seamcut-check.html
// Serve the generated HTML on localhost. Select local files to run sequentially.
import { build } from 'esbuild'
import { audioBuild } from '../../web/audio-build.mjs'
import { studioBuild } from '../../web/studio-build.mjs'
import { encoderBuild } from '../../web/encoder-build.mjs'

const { outputFiles } = await build({
  entryPoints: ['test/browser/full-cut.mjs'],
  plugins: [audioBuild, studioBuild, encoderBuild],
  bundle: true, globalName: 'FullCut', write: false, target: 'es2022',
})
console.log(`<!doctype html><meta charset="utf-8"><title>Seamcut cut verification</title>
<label>Local videos <input type="file" multiple></label>
<output></output><pre></pre>
<script>${outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script')}
const picker = document.querySelector('input')
const statusLine = document.querySelector('output')
const log = document.querySelector('pre')
picker.onchange = async () => {
  picker.disabled = true
  log.textContent = ''
  let count = 0, passed = 0, warnings = 0
  try {
    for (const file of picker.files) {
      statusLine.textContent = 'Checking ' + (count + 1) + ' / ' + picker.files.length
      let result
      try {
        result = await FullCut.checkCut(file)
        if (result.timing.some(track => track.warning)) warnings++
        passed++
      } catch (error) {
        result = { error: String(error), reason: error?.reason }
      }
      log.append(JSON.stringify({ index: ++count, ...result }) + '\\n')
    }
    statusLine.textContent = passed + ' / ' + count + ' decoded, ' + warnings + ' timing warnings'
  } finally { picker.disabled = false }
}
</script>`)
