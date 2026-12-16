# 1.0.62 • İç yapıların kapsamı

1.0.61'de altı rehberli tur dışında kalan 44 girişin ayrımı aşağıdadır. Organları ve birlikte çalışan çiftleri birer seçim olarak sayıyoruz. Kategoriler girişin temsil ettiği yapıyı tanımlar, sahne kalitesini ölçmez.

| Giriş türü | Adet | Kapsam |
|---|---:|---|
| Organ ve bezler | 23 | Diyafram, pankreas, mide, yemek borusu, ince bağırsak, kalın bağırsak, prostat, beyin, epifiz, omurilik, gözler, dalak, timus, bademcikler, deri, hipofiz, böbreküstü bezleri, testisler, rahim, tüpler, vajina, memeler, lenf düğümü |
| Damar veya damar ailesi | 9 | Aort, akciğer damarları, toplardamarlar ve ortak atardamar görünümünü kullanan koroner, şah, böbrek, karın, göz, uzuv damarları |
| Bölge, doku ve bileşik seçim | 12 | Hava yolları, safra kesesi ve yolları, idrar yolları ve mesane, hipotalamus, sinirler, kemikler, eklemler, ağız, diz, iskelet kası, tiroid ve paratiroid, erkek genital yapıları |

## Yeni eğitim şemaları

- Mide kıvrımları, karıştırma dalgası ve bezler
- İnce bağırsak kıvrımları, villus içinde kan ve lenf yolları, emici hücrenin mikrovillusları
- Safra kesesi mukozası, safranın boşalması ve su emilimi
- Mesane üçgeni, boşalma ve şemsiye hücreleri
- Dalakta kırmızı ve beyaz pulpa, alyuvar geçişi ve makrofaj
- Tiroid folikülleri, hormonların kana salınması ve folikül hücresi
- Göz kesiti, retina üzerine odaklanma, çubuklar ve koniler
- Beyin orta kesiti, yarımküreler arası bağlantı ve sinir hücresi

Üç bileşik girişte sırasıyla keseye, mesaneye ve tiroide odaklanılıyor. Her bir yan kanal veya paratiroid için yeni bağımsız tur yok. Diğer 36 giriş önceki yolları kullanıyor. Bunların içinde kolon ve pankreasın kendilerine ait sahneleri var. Diz ile eklemler aynı eklem şemasına, erkek genital yapıları sperm kanalına, hava yolları soluk borusuna yönleniyor. Ayrıntılı hedefler atlas-61.md dosyasında.

Kontroller için apps/web/src/__tests__/routeCoverage.test.ts ve tests/e2e/tours.py çalıştırılır. Birincisi geometri ve hareketi sınar. İkincisi boş kasadan girerek telefon genişliğinde gerçek çizimi, hareket sırasındaki kare farkını ve geri dönüşü denetler.
