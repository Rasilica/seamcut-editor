import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'

// Adapt the pinned engine in both bundles; fail the build if its hooks drift.
const hooks={
  motion:[
    ['* fraction;', '* curve(fraction,layer.ease);'],
    ['checkPose({ ...layer, rotate });',`checkPose({ ...layer, rotate });
      if(![undefined,'normal','screen','multiply','overlay'].includes(layer.blend) ||
         ![undefined,'none','oval','diamond'].includes(layer.shape) ||
         ![undefined,'linear','smooth','smoother','in','out'].includes(layer.ease)) throw RangeError('Invalid layer settings');`],
  ],
  inset:[
    ['async paint(pen, layers, time)', 'async paint(pen, layers, time, surface)'],

    ['if (!pose.opacity)', 'if(surface && pose.opacity) pen=surface(layer.blend); if (!pose.opacity)'],
    ['const pose = poseAt(layer, time);','const pose = {...poseAt(layer, time),shape:layer.shape};'],
    ['pen.globalAlpha = pose.opacity / 100;', `pen.globalAlpha = pose.opacity / 100;
      if(!surface && layer.blend && layer.blend!=='normal') pen.globalCompositeOperation=layer.blend;`],
    ['if (pose.rotate) {',`if(pose.shape==='oval' || pose.shape==='diamond'){
      const [x,y,w,h]=rect;
      pen.translate(x+w/2,y+h/2);
      pen.rotate(pose.rotate*Math.PI/180);
      pen.beginPath();
      if(pose.shape==='oval') pen.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);
      else {pen.moveTo(0,-h/2);pen.lineTo(w/2,0);pen.lineTo(0,h/2);pen.lineTo(-w/2,0);pen.closePath()}
      pen.clip();
      return [-w/2,-h/2,w,h];
    }
    if (pose.rotate) {`],
  ],
  captions:[
    ["['none', 'fade', 'rise']", "['none', 'fade', 'rise','words']"],
    ["if (!animation ||", "if(animation==='words') return {...caption,...emphasis(caption.text,(time-from)/(to-from))}; if (!animation ||"],
    ['text.indexOf(caption.keyword)', '(caption.wordAt ?? text.indexOf(caption.keyword))'],
  ],
  grade:[
    ['return values.some', 'if(grade.look!==undefined){tables(grade.look);return true} return values.some'],
    ['return [...row(0','const result = [...row(0'],
    ['0, 0, 0, 1, 0];','0, 0, 0, 1, 0]; if(grade.look) result.rgb=tables(grade.look); return result;'],
    ['255 * m[14];','255 * m[14]; if(m.rgb) for(let c=0;c<3;c++) data[i+c]=255*m.rgb[c][data[i+c]];'],
  ],
}
export const studioBuild={name:'studio-tools',setup(build){
  build.onLoad({filter:/[\\/]seamcut(-compose)?[\\/]dist[\\/](grade|motion|inset|captions)\.js$/},({path})=>{
    let contents=readFileSync(path,'utf8')
    for(const [before,after] of hooks[path.split(/[\\/]/).pop().slice(0,-3)]){
      if(contents.split(before).length!==2) throw Error('Review '+path+' '+before)
      contents=contents.replace(before,after)
    }
    return {contents:'import {curve,emphasis,tables} from '+JSON.stringify(resolve('web/studio-tools.ts'))+';\n'+contents}
  })
}}
