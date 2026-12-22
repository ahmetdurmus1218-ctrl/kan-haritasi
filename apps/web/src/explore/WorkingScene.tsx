import {useEffect,useMemo,useRef,useState} from 'react'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {Mesh,Vector3} from 'three'
import {loadAsset,loadPackParts,type ModelPart} from '../anatomy/models'
import {packGlb} from '../anatomy/packs'
import type {BodyModel} from '../anatomy/assets.generated'
import type {Tour} from './organTours'
import {heart,type Valve} from './HeartCycle'
import {flowAssets,flowNeedsPack,integrated,type Mechanism} from './OrganFlow'
type Organ=Tour|Mechanism
type Props={id:Organ;focus?:Valve;playing:boolean;near:boolean;reduce:boolean;body:BodyModel}
function Study({id,parts,focus,playing,near,reduce,body}:Props&{parts:ModelPart[]}){
 const scene=useMemo(()=>id==='heart'?heart(parts):integrated(id,parts,body),[id,parts,body])
 const t=useRef(.22),track=useRef(reduce?1:0),zoom=useRef(0)
 const {gl,invalidate}=useThree()
 useEffect(()=>{gl.localClippingEnabled=true;return()=>scene.dispose()},[scene,gl])
 useEffect(()=>{invalidate()},[near,playing,focus,invalidate])
 const aim=useMemo(()=>new Vector3(),[])
 const target:Vector3|undefined=focus?scene.coordinates.get(focus):(scene as {near?:Vector3}).near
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
    d.drawn=id;d.focus=focus??'general';d.zoom=f.toFixed(2);d.reveal=r.toFixed(2);d.body=body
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
  const {id,body}=props
  // Kalp döngüsünün akış yolları erkek referansına göre ayarlı
  const pending=id==='heart'?loadAsset('male','cardio'):Promise.all([
   ...flowAssets(id).map(a=>loadAsset(body,a)),
   ...(flowNeedsPack(id)?[loadPackParts(body,`bas-boyun:${body}`,()=>packGlb(`bas-boyun:${body}`))]:[])
  ]).then(x=>x.flat())
  pending.then(p=>{if(active)setParts(p)},()=>{if(active)setError(true)})
  return ()=>{active=false}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[props.id,props.body])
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
