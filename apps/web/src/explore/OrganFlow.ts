import {Box3,Group,Mesh,MeshStandardMaterial,Plane,Vector3,DoubleSide,CatmullRomCurve3,TubeGeometry,SphereGeometry} from 'three'
import type {ModelPart} from '../anatomy/models'
export const mechanisms={
 lungs:['Havanın yolu','Soluk alırken diyafram aşağı iner, akciğerler genişler. Hava soluk borusundan bronşlara dağılır. Soluk verirken akış tersine döner.'],
 airways:['Bronşlara dağılım','Kıkırdak halkalar soluk borusunun açık kalmasına yardım eder. Hava ana bronşlardan daha ince dallara geçer.'],
 kidneys:['İdrarın toplanması','Böbreğin dış kabuğunda başlayan süzülme ve tüplerdeki işlemlerden sonra idrar, piramit uçlarından küçük çanaklara ve havuzcuğa ulaşır.'],
 liver:['Karaciğere kan gelişi','Bağırsaktan gelen kan kapı toplardamarıyla karaciğere girer ve daha ince dallara ayrılır. Dallar, akış yönünü göstermek için çizildi.'],
 pancreas:['Sindirim salgısının yolu','Enzim içeren sıvı küçük kanallardan ana kanala katılır ve onikiparmak bağırsağına akar. Hormonlar bu kanalı kullanmaz, kana geçer.'],
 'large-intestine':['İçeriğin ilerlemesi','Kas tabakası bölgesel olarak kasılıp gevşer. İtici dalgalar içeriği çıkan kolondan enine ve inen bölümlere taşır.'],
 esophagus:['Yutma dalgası','Yemek borusundaki kaslar lokmanın arkasında sırayla kasılır. Lokma mideye doğru ilerler.']
} as const
export type Mechanism=keyof typeof mechanisms
type Pt=[number,number,number]
export function integrated(id:Mechanism,parts:ModelPart[]){
 const group=new Group(),atlas=new Group(),bounds=new Box3()
 const breathing=id==='lungs'||id==='airways',renal=id==='kidneys',colon=id==='large-intestine'
 const skin=new Plane(new Vector3(0,0,-1),2)
 const materials:MeshStandardMaterial[]=[],updates:((t:number,r:number)=>void)[]=[]
 const extra=new Set<TubeGeometry|SphereGeometry>()
 function mat(color:string,opacity=1){
  const m=new MeshStandardMaterial({color,opacity,transparent:opacity<1,depthWrite:opacity===1,side:DoubleSide,roughness:.7})
  materials.push(m);return m
 }
 group.add(atlas)
 for(const part of parts){
  const label=part.label??''
  const mid=part.box.getCenter(new Vector3())
  if(breathing?!['lungs','airways','diaphragm'].includes(part.structure):renal?mid.x<0||!(part.structure==='kidneys'||['calyces','renal-pelvis'].includes(label)):part.structure!==id)continue
  bounds.union(part.box)
  const lung=part.structure==='lungs',diaphragm=part.structure==='diaphragm'
  const internal=['ducts','porta','calyces','renal-pelvis','papilla','pyramid'].includes(label)||part.structure==='airways'
  const color=internal?(label==='pyramid'?'#cb7969':label==='porta'?'#824661':'#f0b485'):diaphragm?'#90352f':lung?'#ca817c':renal?'#9b433e':id==='liver'?'#863c39':id==='pancreas'?'#db9469':'#c47c72'
  const m=mat(color,internal||diaphragm?1:.86)
  if(!internal&&!diaphragm)m.clippingPlanes=[skin]
  const mesh=new Mesh(part.geometry,m)
  mesh.applyMatrix4(part.matrix);atlas.add(mesh)
  const base=mesh.scale.clone(),y=mesh.position.y
  updates.push((t,r)=>{
   const inhale=(1-Math.cos(t*1.56))*.5
   if(lung){mesh.scale.set(base.x*(1+.045*inhale),base.y*(1+.11*inhale),base.z*(1+.048*inhale));mesh.position.y=y-.009*inhale}
   if(diaphragm){mesh.position.y=y-.022*inhale;mesh.scale.y=base.y*(1-.28*inhale)}
   if(!internal&&!diaphragm)m.opacity=.96-(breathing?.66:renal?.48:.51)*r
   if(colon){
    const i=['cecum','ascending','transverse','descending','sigmoid','rectum'].indexOf(label)
    const pressure=Math.exp(-Math.pow((t*1.1%7)-i-.4,2)*4)
    mesh.scale.copy(base)
    if(label==='transverse')mesh.scale.y*=1-.13*pressure
    else mesh.scale.x*=1-.14*pressure
   }
  })
 }
 const size=bounds.getSize(new Vector3()),scale=2.55/Math.max(size.x,size.y,size.z,.001)
 const center=bounds.getCenter(new Vector3())
 atlas.scale.setScalar(scale);atlas.position.copy(center).multiplyScalar(-scale)
 const dot=new SphereGeometry(1,10,8);extra.add(dot)
 function path(points:Pt[],width:number,tint:string,reverse=false){
  const curve=new CatmullRomCurve3(points.map(p=>new Vector3(...p).sub(center).multiplyScalar(scale)))
  const geom=new TubeGeometry(curve,36,width,12,false);extra.add(geom)
  const channel=new Mesh(geom,mat(tint,.48));group.add(channel)
  const glow=mat(tint);glow.emissive.copy(glow.color).multiplyScalar(.5)
  const count=colon||id==='esophagus'?1:6
  for(let i=0;i<count;i++){
   const d=new Mesh(dot,glow);group.add(d)
   d.scale.set(width*.66,width*.66,width*1.55)
   updates.push((t,r)=>{
    const u=reverse?(1-Math.cos(t*1.56))*.5:((colon?t*.155:t*.39)+i/count)%1
    curve.getPointAt(u,d.position)
    d.quaternion.setFromUnitVectors(new Vector3(0,0,1),curve.getTangentAt(u))
    d.visible=channel.visible=r>.35
   })
  }
 }
 if(breathing){
  for(const sign of [-1,1]){
   path([[0,.654,.02],[0,.584,.009],[.004,.537,-.009],[sign*.036,.505,-.011],[sign*.073,.441,-.008]],.037,'#80d6df',true)
   path([[sign*.036,.505,-.011],[sign*.054,.525,.008],[sign*.08,.545,.009]],.023,'#80d6df',true)
  }
 }else if(renal){
  for(let i=-2;i<=2;i++)path([[.082,.299+i*.014,-.018],[.071,.298+i*.009,-.018],[.059,.296,-.012],[.052,.278,-.011]],.026,'#efc781')
 }else if(id==='pancreas'){
  path([[.088,.359,-.026],[.055,.35,-.008],[.028,.339,.019],[.004,.322,.043],[.016,.308,.048]],.047,'#ffe7a0')
  for(let i=0;i<4;i++)path([[.018*i+.008,.357+.003*i,.038-.016*i],[.018*i+.012,.332+.006*i,.034-.015*i]],.019,'#ffdc88')
 }else if(id==='liver'){
  path([[-.014,.269,.026],[-.016,.329,.03],[-.013,.361,.028]],.068,'#8bbacd')
  for(const d of [-1,1])for(let i=0;i<3;i++)path([[-.013,.361,.028],[d*.029,.369,.037],[d*(.042+.009*i),.342+.027*i,.058]],.032,'#8bbacd')
 }else if(colon)path([[-.057,.145,.053],[-.059,.262,.059],[-.046,.332,.07],[.024,.314,.059],[.093,.337,.046],[.098,.234,.03],[.07,.115,.02],[.011,.081,.018],[0,.036,-.065]],.074,'#e0ae7d')
 else path([[0,.67,-.018],[.003,.54,-.01],[.011,.442,-.005],[.023,.396,.02]],.08,'#ffcb8a')
 return {group,coordinates:new Map<string,Vector3>(),update(t:number,r:number){skin.constant=1.8-1.58*r;updates.forEach(f=>f(t,r))},dispose(){extra.forEach(g=>g.dispose());materials.forEach(m=>m.dispose())}}
}
