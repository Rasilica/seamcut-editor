import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Seamcut 0.1.0 drops extra layer fields. Remove this adapter when the engine accepts gain keys.
export const audioBuild = {
  name: 'seamcut-gain-keys',
  setup(build) {
    build.onLoad({filter:/[\\/]seamcut[\\/]dist[\\/](background|mix|audiofx|tracks)\.js$/}, ({path})=>{
      const source=readFileSync(path,'utf8')
      const background=path.endsWith('background.js')
      const effects=path.endsWith('audiofx.js')
      const tracks=path.endsWith('tracks.js')
      const changes=effects ? [
        ['Object.keys(fx).length !== 3', "Object.keys(fx).length !== (3 + Number(Object.hasOwn(fx,'master')) + Number(Object.hasOwn(fx,'eq')))"],
        ['return fx.gate', 'const eqOn=checkEQ(fx.eq); return masterActive(fx.master) || eqOn || fx.gate'],
        ['const window =', 'const equalize = fx.eq && tone(fx.eq,rate,channels); const finish = masterBus(fx.master, rate, channels); const window ='],
        ['limit(original[j] * gain * gate + background[j] * duck)', 'original[j] * gain * gate + background[j] * duck'],
        ['const result = new Float32Array(original.length);','if(equalize) equalize(original); const result = new Float32Array(original.length);'],
        ['return result;', 'return finish(result);'],
      ] : tracks ? [
        ['mixerOf(clips, copied, source.track, layers)', 'mixerOf(clips, copied, source.track, layers, fx)'],
      ] : background ? [
        ['{ file, at, volume, offset = 0, duration = Infinity }','{ file, at, volume, offset = 0, duration = Infinity, eq, gainKeys }'],
        ['{ ...clip, at, track }','{ ...clip, at, track, eq, gainKeys, offset }'],
      ] : [
        ['this.clip = clip;', 'this.clip = clip; this.filter = clip.eq && tone(clip.eq,form.sampleRate,form.numberOfChannels);'],
        ['for (let channel = 0; channel < numberOfChannels; channel++) {', `if(this.filter){
              const index=(frame-begin)*numberOfChannels;
              for(let c=0;c<numberOfChannels;c++) data[index+c]*=level;
              this.filter(data,index,index+numberOfChannels);
            }
            for (let channel = 0; channel < numberOfChannels; channel++) {`],
        ['+= level * data[','+= (this.filter ? 1 : level) * data['],
        ['soundLevel(this.clip, frame / sampleRate - start)',
         'soundLevel(this.clip, frame / sampleRate - start) * (this.clip.gainKeys ? gainAt(this.clip.gainKeys, this.clip.offset + (frame / sampleRate - start)) : 1)'],
      ]
      let contents=source
      for(const [before,after] of changes){
        if(source.split(before).length!==2) throw Error('Review gain support in '+path)
        contents=contents.replace(before,after)
      }
      if(effects) contents='import { masterActive, masterBus } from '+JSON.stringify(resolve('web/master.ts'))+';\n'+contents
      if(path.endsWith('mix.js')) contents='import { gainAt } from '+JSON.stringify(resolve('web/automation.ts'))+';\n'+contents
      if(effects || path.endsWith('mix.js')) contents='import { tone,checkEQ } from '+JSON.stringify(resolve('web/tone.ts'))+';\n'+contents
      return {contents}
    })
  },
}
