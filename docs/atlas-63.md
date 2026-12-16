# 1.0.63 • Normal işleyiş

Ana girişte 18 atlas seçimi hareketli görünüme geçer. Bunlar 18 bağımsız yeni model değildir. Önceki ayrıntılı turlar ayrı tutulur.

| Seçim | Kaynak ve sınır |
| --- | --- |
| Kalp | HuBMAP HRA odacık, septum, papiller kas ve dört kapak yüzeyi. Uygulama bu yüzeyleri kesit düzlemiyle açar. Kapak deformasyonu, kasılma, çıkış damarlarının uzantıları ve parçacıklar bir eğitim döngüsüdür. |
| Akciğerler ve hava yolları | Aynı solunum düzeneği. Bronşlar, akciğer lobları ve diyafram birlikte görünür. |
| Böbrekler | Referansın tek böbreği, kabuk, piramitler, çanaklar ve havuzcuk. |
| Karaciğer, pankreas, kalın bağırsak, yemek borusu | Her biri kendi atlas geometrisini kullanır. Damar, kanal veya içerik yolunu anlatan çizgiler yaklaşık olup ölçüm değildir. |
| Mide, ince bağırsak, safra kesesi, mesane, dalak, tiroid, göz, beyin, yumurtalık ve kulak | Önceki işleyiş şemalarına kesintisiz kamera geçişi. Tiroid ve kulak için bu girişte ayrı referans kabuğu yoktur. |
| Diğer 32 seçim | Mevcut ayrıntılı atlas yolları. 9 damar seçimi dahildir. |

Önceki 36 girişten 18 tanesi ana organ veya bez, 9 tanesi bölge veya bileşik yapı, 9 tanesi damar seçimiydi. Bunlardan pankreas, yemek borusu ve kalın bağırsak ile bileşik hava yolları yeni işleyiş görünümüne geçti. Geri kalan girişler için atlas-61.md ve atlas-62.md hedefleri geçerlidir.

## Referans ve rapor
Model atıfları paketteki models/ATTRIBUTION.txt dosyasındadır. HuBMAP Human Reference Atlas VH Male ve VH Female (CC BY 4.0), BodyParts3D (Database Center for Life Science, CC BY-SA 2.1 Japan). Geometriler paketin içinden okunur. Renk, hareket, kadraj, akış ve kesitler uygulama tarafından eklenir.

Tahliller yalnız organ bağlantısı sağlar. Görüntüleme raporunda desteklenen tek ve açık bir kapak adı ilgili normal yapıya yaklaştırabilir. İfadeler sınırlı bir Türkçe sözlükle eşleştirilir. Akım hızı, kapak hastalığı, darlık derecesi veya pompa gücü tahmin edilmez. Aynı normal döngü bütün raporlarda kullanılır. Rapor satırı yalnız açık kasanın belleğinde tutulur, bağlantıya yazılmaz.

Tarayıcı denetimi tests/e2e/working.py ile, kaynak eşleştirme ve faz denetimi apps/web/src/__tests__/working.test.ts ile çalışır.
