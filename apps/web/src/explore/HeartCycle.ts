import {CatmullRomCurve3,Color,DoubleSide,Group,Mesh,MeshStandardMaterial,Plane,SphereGeometry,TubeGeometry,Vector3} from 'three'
import type {ModelPart} from '../anatomy/models'
export const valves={mitral:'Mitral kapak',tricuspid:'Triküspit kapak','aortic-valve':'Aort kapağı','pulmonary-valve':'Pulmoner kapak'}
export type Valve=keyof typeof valves

// HuBMAP HRA VH male, CC BY 4.0. Reference meshes stay in their common frame.
// The phase envelope is illustrative, not an ECG, velocity or patient estimate.
export function cycle(t:number){
 const u=t%1
 const ramp=(a:number,b:number)=>{const x=Math.min(1,Math.max(0,(u-a)/(b-a)));return x*x*(3-2*x)}
 const eject=ramp(.09,.16)-ramp(.37,.43),fill=ramp(.49,.55)-ramp(.91,.99)
 return {fill,eject,shorten:ramp(.09,.43)-ramp(.49,.94),atrial:ramp(.78,.97)-ramp(.97,1)}
}
export function heart(parts:ModelPart[]){
 const group=new Group(), tissue=new Group()
 group.add(tissue)
 const center=new Vector3(.021,.479,.032)
 function point(x:number,y:number,z:number){return new Vector3(x,y,z).sub(center).multiplyScalar(21).applyAxisAngle(new Vector3(0,1,0),-.71)}
 const cut=new Plane(new Vector3(0,0,-1),1.9)
 const coordinates=new Map<string,Vector3>()
 const motions:Array<(phase:ReturnType<typeof cycle>,t:number)=>void>=[]
 const materials:MeshStandardMaterial[]=[]
 const extras=new Set<TubeGeometry|SphereGeometry>()
 function material(color:string){
  const m=new MeshStandardMaterial({color,side:DoubleSide,roughness:.62})
  materials.push(m);return m
 }
 const structures=parts.filter(p=>p.structure==='heart')
 for(const p of structures){
  const key=p.label!,v=Object.hasOwn(valves,key),atrium=key.endsWith('atrium'),vent=key.endsWith('ventricle')
  const m=material(v?'#ffdaab':key==='septum'?'#ba6656':atrium?'#994a4a':key==='papillary'?'#cb8170':'#a8403a')
  const opening={value:0}
  if(!v)m.clippingPlanes=[cut]
  else m.onBeforeCompile=shader=>{
   shader.uniforms.opening=opening
   shader.vertexShader='uniform float opening;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    float radius=length(position.xz);
    float excursion=opening*(1.0-smoothstep(0.03,0.76,radius));
    transformed.xz+=position.xz/max(radius,0.025)*excursion*0.29;
    transformed.y-=0.13*excursion;`)
  }
  const c=p.box.getCenter(new Vector3()),pivot=new Group()
  pivot.position.copy(point(c.x,c.y,c.z))
  coordinates.set(key,pivot.position)
  pivot.rotation.y=-.71
  const mesh=new Mesh(p.geometry,m)
  mesh.applyMatrix4(p.matrix)
  mesh.position.sub(c).multiplyScalar(21)
  mesh.scale.multiplyScalar(21)
  mesh.name=key
  pivot.add(mesh);tissue.add(pivot)
  motions.push(({fill,eject,shorten,atrial})=>{
   if(v){
    const open=key==='mitral'||key==='tricuspid'?fill:eject
    opening.value=open
    pivot.scale.set(1+.08*open,1-.26*open,1+.1*open)
    pivot.rotation.x=.35*open
    m.emissive.setRGB(.19*open,.08*open,.02*open)
   }else if(vent||atrium){
    const squeeze=vent?shorten:atrial
    pivot.scale.set(1-.115*squeeze,1-.063*squeeze,1-.09*squeeze)
    pivot.position.y=(c.y-center.y)*21+(vent?.056:-.03)*squeeze
   }
  })
 }
 const bead=new SphereGeometry(1,12,8);extras.add(bead)
 for(const left of [true,false]){
  const inlet=coordinates.get(left?'mitral':'tricuspid')!
  const outlet=coordinates.get(left?'aortic-valve':'pulmonary-valve')!
  const top=coordinates.get(left?'left-atrium':'right-atrium')!
  const bottom=coordinates.get(left?'left-ventricle':'right-ventricle')!.clone()
  bottom.y-=.36
  const end=left?point(-.013,.544,.019):point(.047,.547,.016)
  const arch=[outlet.clone(),outlet.clone().add(new Vector3(left?-.12:.07,.42,.08)),end]
  const tube=new TubeGeometry(new CatmullRomCurve3(arch),24,.165,18,false)
  extras.add(tube)
  const wall=material(left?'#ae5344':'#825b65');wall.transparent=true;wall.opacity=.39;wall.depthWrite=false
  tissue.add(new Mesh(tube,wall))
  const flow=material(left?'#ff9c74':'#78bfdb')
  flow.emissive=new Color(left?'#ce452b':'#22618a')
  for(const incoming of [true,false]){
   const path=new CatmullRomCurve3(incoming?[top.clone(),inlet.clone(),bottom]:[bottom,...arch])
   for(let i=0;i<10;i++){
    const particle=new Mesh(bead,flow);particle.scale.set(.025,.025,.07);group.add(particle)
    motions.push(({fill,eject},t)=>{
     const a=incoming?fill:eject
     particle.visible=a>.04
     const u=(t*(incoming?2.1:2.9)+i/10)%1
     path.getPointAt(u,particle.position)
     particle.quaternion.setFromUnitVectors(new Vector3(0,0,1),path.getTangentAt(u))
     particle.scale.z=.042+.05*a
    })
   }
  }
 }
 return {group,coordinates,update(t:number,reveal:number){
  cut.constant=1.85-1.66*reveal
  const phase=cycle(t);motions.forEach(f=>f(phase,t))
 },dispose(){materials.forEach(m=>m.dispose());extras.forEach(g=>g.dispose())}}
}
