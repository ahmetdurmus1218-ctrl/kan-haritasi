import {it,expect} from 'vitest'
import {reference} from '../explore/reportReference'
import {cycle} from '../explore/HeartCycle'
it('dolum ve ejeksiyon kapakları aynı anda açılmaz',()=>{
 for(let i=0;i<=100;i++){
  const {fill,eject}=cycle(i/100)
  expect(fill*eject).toBe(0)
 }
 expect(cycle(.2).eject).toBe(1)
 expect(cycle(.7).fill).toBe(1)
})
it('yalnız tek ve açık kapak ifadesi yapısal odak verir',()=>{
 expect(reference('Mitral kapakta hafif yetersizlik.')?.focus).toBe('mitral')
 expect(reference('Aort kapağı normal.')?.focus).toBe('aortic-valve')
 for(const text of ['Kalp normal.','Mitral kapak değerlendirilemedi.','Mitral kapak ve triküspit kapak normal.','Mitral kapak şüpheli.','Aort çapı 32 mm','Ferritin 8,2 ng/mL'])expect(reference(text)?.focus).toBeUndefined()
})

it('başlık yerine bulgu cümlesini açar',()=>{
 expect(reference('EKOKARDİYOGRAFİ RAPORU\nKalp boyutları normal.')?.line).toBe('Kalp boyutları normal.')
})

it('rapor cümlesini adı geçen organa bağlar',()=>{
 const cases:[string,string][]=[
  ['Böbreküstü bezleri olağandır.','adrenals'],['Sağ sürrenal bezde 12 mm nodül izlendi.','adrenals'],['Sol böbrekte 6 mm taş izlendi.','kidneys'],
  ['Aort yetmezliği hafif derecededir.','heart'],['Pulmoner darlık izlenmedi.','heart'],['Safra kesesinde 8 mm taş izlendi.','gallbladder'],
  ['Tiroid sağ lobda 9 mm nodül izlendi.','thyroid'],['Mide antrumunda hiperemi izlendi.','stomach'],['Dalak boyutu artmıştır.','spleen'],
  ['Pankreas başında kistik lezyon.','pancreas'],['Sol frontal lobda gliozis odağı izlendi.','brain'],['Prostat hacmi artmıştır.','prostate'],
  ['Uterusta 3 cm miyom izlendi.','uterus'],['Sağ overde kist izlendi.','ovaries'],['Mesane duvarı kalınlaşmıştır.','urinary-tract'],
  ['Sigmoid kolonda polip izlendi.','large-intestine'],['L4-L5 düzeyinde disk protrüzyonu izlendi.','spinal-cord'],['Medial menisküste yırtık izlendi.','knee'],
  ['Karaciğer parankiminde yağlanma izlendi.','liver'],['Sağ akciğer alt lobda nodül izlendi.','lungs'],['Sol ventrikül hipertrofisi mevcut.','heart']]
 for(const [text,id] of cases)expect([text,reference(text)?.id]).toEqual([text,id])
})
it('sıralı kapak ifadesinde tek kapağa odaklanmaz, "triküspid" yazımını tanır',()=>{
 for(const text of ['Mitral ve triküspit yetmezlik izlendi.','Mitral, aort ve triküspid kapaklar doğal.']){expect(reference(text)?.id).toBe('heart');expect(reference(text)?.focus).toBeUndefined()}
 expect(reference('Hafif triküspid yetersizliği.')?.focus).toBe('tricuspid')
 expect(reference('Aort darlığı izlendi.')?.focus).toBe('aortic-valve')
})
it('önce dikkat çeken cümleyi seçer, tanımadığı metinde bağlantı vermez',()=>{
 expect(reference('Karaciğer boyutu normaldir. Safra kesesinde taş izlendi.')?.id).toBe('gallbladder')
 expect(reference('Hasta kontrol için geldi.')).toBeUndefined()
})
