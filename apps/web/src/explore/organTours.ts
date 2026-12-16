
import { INSIDE } from './inside/registry';
import { levelView, type LevelView } from './interiorNav';
import type { OrganInteriorDefinition } from '@kh/analysis';

export const tours = {
 stomach:[
 ['Mide','Yemek borusundan gelen besinler mideye dolar. Dar çıkış, onikiparmak bağırsağına açılır.'],
 ['İç yüzey kıvrımları','Boşken belirgin olan kıvrımlar, mide doldukça açılabilir. Açık renkli halka mide çıkışını gösteriyor.'],
 ['Karıştıran dalga','Kasılmalar içeriği çıkışa iter. Çıkış daraldığında bir kısmı geri dönerek karışır.'],
 ['Mide bezleri','Yüzeydeki çukurlar bezlere açılır. Mukus yüzeyi korur. Bezlerdeki pembe hücreler asit salgılayan hücreleri temsil eder.']],
 'small-intestine':[
 ['İnce bağırsak','Onikiparmak bağırsağı, jejunum ve ileum boyunca besinler sindirilir ve emilir.'],
 ['Kıvrımlardan villuslara','Bağırsak duvarındaki kıvrımların üzerinde parmak benzeri villuslar uzanır. Bunlar emilim yüzeyini genişletir.'],
 ['Bir villusun içi','Şekerler ve aminoasitler kılcal kan damarlarına geçer. Yağların önemli bir kısmı ortadaki lenf damarına katılır.'],
 ['Fırçamsı kenar','Emici hücrelerin üst yüzündeki ince mikrovilluslar besinlerle temas alanını artırır.']],
 gallbladder:[
 ['Safra kesesi','Karaciğerin ürettiği safra, kesede depolanabilir. İnce kanal keseyi safra yollarına bağlar.'],
 ['Kesenin iç yüzeyi','Ağ biçimli mukoza kıvrımları safrayla temas eder. Dar boyun kısmı kese kanalına açılır.'],
 ['Safra akışı','Yemekten sonra kese kasıldığında safra, kese kanalından ortak safra kanalına ve onikiparmak bağırsağına ilerler.'],
 ['Suyu geri alan yüzey','Uzun yüzey hücreleri su ve tuzların geri emilmesine yardım eder. Böylece kesede kalan safra yoğunlaşır.']],
 'urinary-tract':[
 ['Mesane','İki üreter idrarı böbreklerden mesaneye taşır. Alttaki üretra idrarın çıkış yoludur.'],
 ['Mesane üçgeni','İki üreterin girişleri ve üretranın başlangıcı arasında daha düz bir üçgen bulunur. Çevresinde mukoza kıvrımları vardır.'],
 ['Boşalma','Mesane duvarındaki kas tabakası kasılır. Çıkış gevşediğinde idrar üretradan ilerler.'],
 ['Şemsiye hücreleri','Yüzeydeki iri hücreler, mesane dolarken yassılaşarak iç yüzeyin gerilmesine uyum sağlar.']],
 spleen:[
 ['Dalak','İç kenardaki damarlar kanı dalağa getirir ve dalaktan uzaklaştırır.'],
 ['Kırmızı ve beyaz pulpa','Kırmızı bölgeler kanın süzülmesine katılır. Küçük atardamarların çevresindeki açık renkli bölgeler bağışıklık hücrelerinden zengindir.'],
 ['Dar aralıklardan geçiş','Esnek alyuvarlar dalağın toplardamar boşluklarına dar aralıklardan geçer. Esnekliğini kaybedenler burada tutulabilir.'],
 ['Makrofaj','Bu bağışıklık hücresi eskimiş alyuvarı çevreleyerek içine alabilir. Demirin yeniden kullanılmasına yardım eder.']],
 thyroid:[
 ['Tiroid bezi','Soluk borusunun iki yanındaki loblar ince bir köprüyle birleşir. Bu tur tiroidi gösterir.'],
 ['Foliküller','Bez, içinde kolloid adı verilen maddeyi saklayan küçük keseciklerden oluşur.'],
 ['Kana salınma','Folikül hücreleri kolloiddeki öncülleri işler. Tiroid hormonları hücrelerin dış tarafından kılcal damara geçer.'],
 ['Folikül hücresi','Kolloide bakan kenarda küçük kesecikler oluşur. Hücrenin karşı tarafında kılcal damar bulunur.']],
 eyes:[
 ['Göz','Renkli iris ortadaki göz bebeğinin açıklığını ayarlar. Görme siniri gözün arkasından çıkar.'],
 ['Mercek ve ağ tabaka','Öndeki saydam kornea ve mercek ışığı kırar. Arkadaki ince retina ışığı algılar.'],
 ['Işığın yolu','Paralel ışınlar kornea ve mercekte yön değiştirir. Şemada retina üzerinde aynı noktada buluşurlar.'],
 ['Çubuk ve koni hücreleri','Çubuklar az ışıkta görmeye yardım eder. Koniler renkleri ve ince ayrıntıları ayırt etmeye katkıda bulunur.']],
 brain:[
 ['Beyin','Kıvrımlı kabuk iki yarımküreyi örter. Arka alt bölümde beyincik, tabanda beyin sapı bulunur.'],
 ['Orta kesit','Yay biçimli nasırlı cisim iki yarımküreyi bağlar. Altındaki mavi alan beyin sıvısı içeren boşluğu temsil eder.'],
 ['Yarımküreler arası iletişim','Nasırlı cisimdeki sinir lifleri iki yarımküre arasında sinyal taşır. Noktalar uyarının ilerlemesini gösterir.'],
 ['Sinir hücresi','Dallanan uzantılar sinyal alır. Uyarı, kılıflı akson boyunca uç dallara iletilir.']],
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
