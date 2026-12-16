const routes = {
 'ic.tooth/odontoblast':'odontoblast',
 'ic.venule/leukocyte':'leukocyte',
 'ic.nasal-cavity/cilia':'nasal',
 'brain.ventricles/ependymal':'ependymal',
 'brain.meninges/dura':'dura',
 'brain.meninges/arachnoid':'arachnoid',
 'brain.meninges/pia':'pia',
 'ic.parathyroid/cell':'chief',
 'ic.gonads/hormone-cells':'follicle',
 'uterus/stromal':'stroma',
 'tissue.endometrium/gland':'gland',
 'tissue.myometrium/tissue':'smooth',
 'ear.middle/wall':'middle',
 'ear.vestibule/crista':'crista',
 'ear.vestibule/hair':'hair',
 'ic.tendon/cell':'tendon',
 'ic.ligament/cell':'ligament',
 'ic.hypodermis/adipocyte':'fat',
 'ic.sebaceous-gland/sebocyte':'sebum',
 'adipose/cell':'fat',
} as const;
export type Micro = typeof routes[keyof typeof routes];
export function microFor(organ:string,stage:string):Micro|undefined {
 const key=organ+'/'+stage;
 return Object.hasOwn(routes,key)?routes[key as keyof typeof routes]:undefined;
}
