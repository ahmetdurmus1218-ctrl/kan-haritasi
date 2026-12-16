import {useEffect,useMemo,useRef,useState} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {Box3,DoubleSide,Group,Mesh,MeshStandardMaterial,Plane,Vector3} from 'three'
import {loadAsset,type LoadableAsset,type ModelPart} from '../anatomy/models'
import {buildTour} from './TourScene'
import type {Tour} from './organTours'
import {heart,type Valve} from './HeartCycle'
import {mechanisms,integrated,type Mechanism} from './OrganFlow'
type Organ=Tour|Mechanism
const source:Partial<Record<Organ,LoadableAsset>>={airways:'respiratory',pancreas:'digestive','large-intestine':'digestive',esophagus:'digestive',heart:'cardio',lungs:'respiratory',liver:'digestive',kidneys:'urinary',stomach:'digestive',gallbladder:'digestive','small-intestine':'digestive','urinary-tract':'urinary',brain:'nervous',eyes:'nervous',spleen:'immune',ovaries:'reproductive'}
function process(id:Tour,parts:ModelPart[]){
 const group=new Group(), animation=buildTour(id,2)
 const shell=new Group()
 const plane=new Plane(new Vector3(0,0,-1),2)
 const outer=new MeshStandardMaterial({color:id==='lungs'?'#bd7c72':'#9c5046',roughness:.63,clippingPlanes:[plane],side:DoubleSide})
 const bounds=new Box3()
 for(const p of parts.filter(p=>p.structure===id)){
  const m=new Mesh(p.geometry,outer)
  m.applyMatrix4(p.matrix);shell.add(m);bounds.union(p.box)
 }
 const size=bounds.getSize(new Vector3())
 const scale=2.68/Math.max(.001,size.x,size.y,size.z)
 shell.scale.setScalar(scale)
 shell.position.copy(bounds.getCenter(new Vector3())).multiplyScalar(-scale)
 group.add(shell,animation.group)
 return {group,coordinates:new Map<string,Vector3>(),update(t:number,r:number){
   plane.constant=1.6-3.3*r
   shell.visible=r<.99
   animation.group.visible=!shell.children.length||r>.27
   animation.group.scale.setScalar(.51+.49*r)
   animation.animate.forEach(f=>f(t))
 },dispose(){outer.dispose();animation.dispose()}}
}
type Props={id:Organ;focus?:Valve;playing:boolean;near:boolean;reduce:boolean}
function Study({id,parts,focus,playing,near,reduce}:Props&{parts:ModelPart[]}){
 const scene=useMemo(()=>id==='heart'?heart(parts):Object.hasOwn(mechanisms,id)?integrated(id as Mechanism,parts):process(id as Tour,parts),[id,parts])
 const t=useRef(.22),track=useRef(reduce?1:0),zoom=useRef(0)
 const {gl,invalidate}=useThree()
 useEffect(()=>{gl.localClippingEnabled=true;return()=>scene.dispose()},[scene,gl])
 useEffect(()=>{invalidate()},[near,playing,focus,invalidate])
 const aim=useMemo(()=>new Vector3(),[])
 const target=focus?scene.coordinates.get(focus):undefined
 useFrame(({camera},dt)=>{
  const step=Math.min(.08,dt)
  if(playing)t.current+=step*.76
  track.current=reduce?1:Math.min(1,track.current+step*.63)
  const u=track.current,r=u*u*(3-2*u)
  const z=near&&u>.45?1:0
  zoom.current=reduce?z:zoom.current+(z-zoom.current)*(1-Math.exp(-step*4))
  const f=zoom.current
  aim.set(0,0,0)
  if(target)aim.copy(target).multiplyScalar(f)
  const distance=6.45-.85*r-(target?3.05:.91)*f
  camera.position.set(aim.x+1.18*(1-r),aim.y+.28*(1-r),aim.z+distance)
  camera.lookAt(aim)
  scene.update(t.current,r)
  if(id==='heart'){
   const indicator=gl.domElement.closest('[data-cycle]')?.querySelector('[data-phase]')
   const phase=t.current%1
   const label=phase<.09?'Basınç artışı':phase<.43?'Pompalama':phase<.49?'Gevşeme':'Dolum'
   if(indicator&&indicator.textContent!==label)indicator.textContent=label
  }
  let marked=false
  scene.group.traverseVisible(o=>{
   if(!(o instanceof Mesh)||marked||(id==='heart'&&o.name!=='mitral'))return
   marked=true
   o.onAfterRender=()=>{
    const d=gl.domElement.dataset
    d.drawn=id;d.focus=focus??'general';d.zoom=f.toFixed(2);d.reveal=r.toFixed(2)
    if(id==='heart'&&o.name==='mitral')d.valve=o.parent!.rotation.x.toFixed(3)
   }
  })
  if(playing||u<1||Math.abs(f-z)>.001)invalidate()
 })
 return <primitive object={scene.group}/>
}
export function WorkingScene(props:Props){
 const [parts,setParts]=useState<ModelPart[]|null>(null),[error,setError]=useState(false)
 useEffect(()=>{
  let active=true
  const asset=source[props.id]
  const pending=asset?loadAsset(props.id==='ovaries'?'female':'male',asset):Promise.resolve([])
  pending.then(p=>{if(active)setParts(p)},()=>{if(active)setError(true)})
  return ()=>{active=false}
 },[props.id])
 if(error)return <p className="p-5">Referans model açılamadı. Geri dönüp yeniden deneyebilirsin.</p>
 if(!parts)return <p className="p-5">Kesit hazırlanıyor…</p>
 return <Canvas frameloop="demand" camera={{fov:36,position:[0,0,6.45]}} dpr={[1,1.5]} gl={{antialias:true,localClippingEnabled:true}}>
  <hemisphereLight intensity={1.15} color="#fff1dc" groundColor="#54404d"/>
  <directionalLight intensity={2.35} position={[-3,4,4]} color="#fff3e6"/>
  <directionalLight intensity={1.75} position={[2,1,-2]} color="#ffbc99"/>
  <directionalLight intensity={.64} position={[2,-1,2]} color="#bce1fb"/>
  <Study {...props} parts={parts}/>
 </Canvas>
}
