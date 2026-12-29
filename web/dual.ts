export type Levels = readonly [number, number]

export function checkLevels(value: unknown): asserts value is Levels {
  if (!Array.isArray(value) || value.length !== 2 ||
      !value.every(n => Number.isFinite(n) && n >= 0 && n <= 1)) throw new RangeError('Invalid audio levels')
}

export function mixPair(a: Float32Array, b: Float32Array, [first, second]: Levels) {
  return a.map((sample, i) => Math.max(-1, Math.min(1, sample * first + b[i]! * second)))
}

export type Stem = {readonly track:0|1; readonly from:number; readonly to:number}
export function validStem(s:Stem) {
  return !!s && (s.track===0 || s.track===1) && Number.isFinite(s.from) && s.from>=0 &&
    Number.isFinite(s.to) && s.to>s.from && s.to<=604800
}

// Position each window on the original clock to avoid cumulative rounding drift.
export function convertPCM(data:Float32Array, hz:number, width:number, rate:number, channels:number, count:number, phase:number) {
  const output=new Float32Array(count*channels)
  for(let i=0;i<count;i++){
    const pos=phase+i*hz/rate
    const frame=Math.floor(pos)
    const fraction=pos-frame
    for(let c=0;c<channels;c++){
      const j=frame*width+c%width
      const a=data[j]??0
      output[i*channels+c]=a+fraction*((data[j+width]??a)-a)
    }
  }
  return output
}
