
import { INSIDE } from './inside/registry';
import { levelView, type LevelView } from './interiorNav';
import type { OrganInteriorDefinition } from '@kh/analysis';

export const tours = {
 heart: [
 ['Kalbin dışı','Kalp kası kanı iki ayrı devrede pompalar. Üstteki büyük damarlar akciğerlere ve vücuda bağlanır.'],
 ['Dört odacık','Üstte iki kulakçık, altta iki karıncık var. Açık renkli kapakçıklar kanın geri kaçmasını önlemeye yardım eder.'],
 ['Kan yolu','Mavi yol sağ kalpten akciğere, kırmızı yol sol kalpten vücuda gider. Renkler oksijen farkını anlatır.'],
 ['Kalp kası hücreleri','Çizgili kas hücreleri dallanarak birleşir. Kasılma sırasında lifler kısalır.']],
 lungs: [
 ['Akciğerlerin dışı','Nefes borusu iki ana bronşa ayrılır. Sağ ve sol akciğer göğüs boşluğunu paylaşır.'],
 ['Bronş ağacı','Kalın bronşlardan daha ince bronşçuklara ilerle. Hava bu dalların ucundaki keseciklere ulaşır.'],
 ['Hava kesecikleri','Alveoller nefesle genişler. Kılcal damarlar yüzeylerini sarar.'],
 ['İnce gaz değişim yüzeyi','Oksijen, yassı yüzey hücrelerinin oluşturduğu ince sınırı geçerek kılcal damardaki kana ulaşır.']],
 kidneys: [
 ['Böbreğin dışı','Kan damarları iç kenardan girip çıkar. İdrar, açık renkli idrar yolundan mesaneye gider.'],
 ['Kabuk ve öz','Dışta kabuk, içte piramit biçimli öz bölgeleri var. Toplayıcı sistem idrarı ortada birleştirir.'],
 ['Nefronun yolu','Kılcal yumaktan süzülen sıvı kıvrımlı tüplere ve U biçimli Henle kulpuna ilerler.'],
 ['Glomerül filtresi','Kılcal damar yumağının çevresindeki podositlerin uzantıları süzme bariyerinin bir parçasıdır.']],
 liver: [
 ['Karaciğerin dışı','Karaciğere bağırsaktan gelen kan kapı toplardamarıyla ulaşır.'],
 ['Lobüller','Küçük işlev birimlerini altıgen bir şemayla görüyorsun. Her birinin ortasında bir toplardamar var.'],
 ['Çevreden merkeze','Kan, lobülün kenarlarındaki küçük damarlardan ince kan boşluklarına ve merkez toplardamarına akar.'],
 ['Karaciğer hücreleri','Hepatositlerin arasındaki ince yeşil kanalcıklar safrayı toplar. Safra akışı kanın ters yönündedir.']],
 ovaries: [
 ['Yumurtalığın dışı','Yumurtalıkta farklı gelişim aşamalarındaki foliküller bulunur.'],
 ['Foliküller','Kabukta görülen farklı büyüklükteki keseciklerin her biri bir yumurta hücresini çevreler.'],
 ['Folikül gelişimi','Büyüyen folikül içinde sıvı dolu bir boşluk genişler. Bu hızlandırılmış bir şemadır.'],
 ['Yumurta hücresi','Ortadaki hücreyi koruyucu bir tabaka ve çevresindeki destek hücreleri sarar.']],
 ear: [
 ['Kulak kepçesi','Dış kulak sesi toplayarak kulak kanalına yönlendirir.'],
 ['Zar ve kemikçikler','Ses kulak zarını titreştirir. Çekiç, örs ve üzengi bu titreşimi iç kulağa taşır.'],
 ['Koklea','Salyangoz biçimli iç kulaktaki sıvı hareketi duyu hücrelerinin bulunduğu zarı etkiler.'],
 ['Tüylü duyu hücreleri','Hücrelerin üzerindeki ince uzantılar eğildiğinde mekanik hareket sinir sinyaline çevrilir.']],
} as const;
export type Tour = keyof typeof tours;
export const isTour = (id:string): id is Tour => Object.hasOwn(tours,id);
export function layerLabel(scene:LevelView['scene'],level:LevelView['level'],micro?:string) {
 if(micro)return 'Şematik yakın plan';
 if(scene.kind==='inside') {
   if(scene.id==='hucre')return 'Genel hücre şeması · özgül katman henüz yok';
   return INSIDE[scene.id].kind==='atlas'?'Şematik doku atlası':'Eğitim simülasyonu';
 }
 if(scene.kind==='wall')return 'Şematik katman kesiti';
 return level==='tissue'||level==='wall'?'Bu katman henüz yok · iç görünüm':'Temsili iç yapı';
}
export function coverage(def:OrganInteriorDefinition){
 return def.stages.map((st,i)=>{
 const {scene,micro,level}=levelView(def,i);
 return {step:st.id,geometry:micro?micro:scene.kind==='inside'?scene.id:scene.kind==='wall'?'wall':def.interiorScene.kind,
 label:layerLabel(scene,level,micro)};
 });
}
