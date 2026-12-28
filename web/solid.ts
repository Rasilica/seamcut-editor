import { AmbientLight, DirectionalLight, IcosahedronGeometry, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Scene, TorusGeometry, TorusKnotGeometry, WebGLRenderer } from 'three'

export function studio3D(){
  const canvas=document.createElement('canvas')
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true})
  if(!context) throw Error('WebGL unavailable')
  const renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
  renderer.setSize(600,600,false)
  const camera=new PerspectiveCamera(38,1,.1,30)
  const world=new Scene()
  const key=new DirectionalLight(0xfff3df,3)
  const rim=new DirectionalLight(0x81aaff,4)
  rim.position.set(-2,2,-3)
  const material=new MeshStandardMaterial({roughness:.28,metalness:.32})
  const knot=new TorusKnotGeometry(.84,.26,160,24)
  const crystal=new IcosahedronGeometry(1.42,1)
  const ring=new TorusGeometry(1.36,.075,20,96)
  const main:Mesh=new Mesh(knot,material)
  const inner=new Mesh(ring,material)
  const core=new Mesh(crystal,material)
  core.scale.setScalar(.42)
  inner.scale.setScalar(.78)
  world.add(main,inner,core,key,rim,new AmbientLight(0xffffff,.55))
  return {
    draw(ctx:CanvasRenderingContext2D,shape:string,a:number,zoom:number,light:number){
      if(renderer.getContext().isContextLost()) throw Error('WebGL context lost')
      material.color.set(ctx.fillStyle as string)
      main.geometry=shape==='knot'?knot:shape==='rings'?ring:crystal
      inner.visible=core.visible=shape==='rings'
      main.rotation.set(.4+.45*Math.sin(a),a,.3)
      inner.rotation.set(a,.5,a*.5)
      core.rotation.set(.3,-a,.4)
      key.position.set(light,2,3)
      camera.position.set(1.2*Math.sin(a),.4,6/zoom)
      camera.lookAt(0,0,0)
      renderer.render(world,camera)
      ctx.drawImage(renderer.domElement,-300,-315)
    },
    dispose(){
      for(const item of [knot,crystal,ring,material,renderer]) item.dispose()
    }
  }
}
