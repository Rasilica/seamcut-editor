import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'

export function notices(folder, sync) {
  copyFileSync('LICENSE', `${folder}/LICENSE`)

  const packageOf = name => JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'))
  const [mediabunny, encoder] = [packageOf('mediabunny'), packageOf('@mediabunny/aac-encoder')]
  const licenseOf = file => readFileSync(`node_modules/${file}`, 'utf8')
  writeFileSync(`${folder}/THIRD-PARTY.txt`, `This page contains Mediabunny ${mediabunny.version} and its AAC encoder ${encoder.version}, both unchanged.
Their source code: https://github.com/Vanilagy/mediabunny/tree/v${mediabunny.version}

The encoder is only loaded in browsers that cannot encode AAC. It contains a part of FFmpeg, which is
licensed under the LGPL 2.1 or later and also printed below. How that part is built is in the folder
packages/aac-encoder of the source code above.

${licenseOf('mediabunny/LICENSE')}

${licenseOf('@mediabunny/aac-encoder/licenses/ffmpeg/LICENSE.md')}

${licenseOf('@mediabunny/aac-encoder/licenses/ffmpeg/COPYING.LGPLv2.1')}

${sync ? 'resubsync (https://github.com/Rasilica/resubsync)\n' + readFileSync(`${sync}/../LICENSE`, 'utf8') + '\n' + readFileSync(`${sync}/THIRD-PARTY.txt`, 'utf8') : ''}`)
}
