# İç yapı kapsamı · 1.0.60

118 organ, bölge ve bağlantı kaydı. Her satır mevcut kayıt tanımındaki sırayı izler. Ortak motor, tanıma göre farklı geometri çizer. Dış modelin kesiti bazı girişlerde önceliklidir. Doku atlası ortak şematik katmanları kullanır. Aynı sahne içinde odak veya kamera değişikliği ayrı bir model sayılmaz. Bu liste çalışma zamanı testi değildir.

- Kalın bağırsak için lümen, içerik ve hareket aynı haustra yüzeyinde çizilir. Duvar ayrı bir kesittir. Kript ve kolonosit, şematik doku atlasındadır.
- Pankreasta asinus ve kanal ile adacık ve kılcal kan akışı ayrı çizilir. Duodenum bağlantısı başka bir rotaya gider. Tek parça bir hasta modeli yoktur.
- Yerel Chromium kontrolünde bu iki rotanın altı sahne durumu bileşen düzeyinde çizildi. Diğer satırlar kaynak kodundan çıkarıldı.

|Organ veya bölge|İç yapı|İzlenen yol|Doku ve hücre için tanımlı sahneler|
|---|---|---|---|
|Dalak (`spleen`)|Dolu doku|Dalağın içi: pulpa → Kan akışı ve süzme → Yaşlı alyuvarların ayıklanması → Kandaki mikroplara yanıt → Kırmızı ve beyaz pulpa → Kırmızı pulpa → Beyaz pulpa → Lenfosit|Şematik atlas · dalak|
|Timus (`ic.thymus`)|Dolu doku|Timusun içi: lobüller → Hücrelerin yolculuğu → Seçilim: kendini tanıma → Korteks ve medulla → Timus dokusu → T lenfosit|Şematik atlas · timus|
|Bademcik (`ic.tonsil`)|Dolu doku|Bademciğin içi → Mikrop örnekleme → Bağışıklık yanıtı → Lenf dokusu → Lenfosit|Şematik atlas · bademcik|
|Lenf düğümü (`ic.lymph-node`)|Dolu doku|Lenf düğümünün içi → Lenf akışı → Antijen sunumu → Antikor ve bellek → Korteks, parakorteks, medulla → Lenf düğümü dokusu → Lenfosit|Simülasyon · lenf|
|Hipotalamus (`ic.hypothalamus`)|Dolu doku|Hipotalamusun içi: çekirdekler → Algılama → Hipofize komut → Çekirdekler → Nörosekretuvar nöron|Simülasyon · hormon|
|Epifiz (pineal bez) (`ic.pineal`)|Dolu doku|Epifizin içi → Işık sinyalinin yolu → Melatonin salgısı → Pinealosit|Şematik atlas · epifiz|
|Meme bezi (`ic.breast`)|Dolu doku|Memenin içi: lobüller ve kanallar → Hormonlarla değişim → Süt yapımı → Sütün akışı → Lobül, kanal, stroma → Terminal kanal–lobül birimi → Luminal ve miyoepitel hücre|Şematik atlas · meme|
|Diyafram (`diaphragm`)|Dolu doku|Diyaframın içi: kas lifleri → Komut: frenik sinir → Kasılma: soluk alma → Kas lifi|Simülasyon · sarkomer|
|Yağ dokusu (`adipose`)|Dolu doku|Yağ dokusunun içi → Depolama → Enerjinin salınması → Adiposit|Özel sahne belirtilmemiş|
|Yarıküreler (uç beyin) (`brain.cerebrum`)|Dolu doku|Yarıkürelerin içi → Çapraz yönetim → İki yarıküre konuşur → Sol yarıküre → Sağ yarıküre → Beş lob → Korteks|Simülasyon · noron|
|Alın (frontal) lobu (`brain.frontal`)|Dolu doku|Alın (frontal) lobu: içi → Planlama ve karar → Hareket komutu → Konuşma üretimi → Bölümleri → Korteks (gri cevher) → Altındaki beyaz cevher → Piramidal nöron → Sinaps → Sinyal ve nörotransmitter|Simülasyon · noron|
|Yan kafa (parietal) lobu (`brain.parietal`)|Dolu doku|Yan kafa (parietal) lobu: içi → Dokunma ve ağrı duyusu → Uzamsal algı → Bölümleri → Korteks (gri cevher) → Altındaki beyaz cevher → Piramidal nöron → Sinaps → Sinyal ve nörotransmitter|Simülasyon · noron|
|Şakak (temporal) lobu (`brain.temporal`)|Dolu doku|Şakak (temporal) lobu: içi → İşitme → Dil anlama → Bellek → Bölümleri → Korteks (gri cevher) → Altındaki beyaz cevher → Piramidal nöron → Sinaps → Sinyal ve nörotransmitter|Simülasyon · noron|
|Arka kafa (oksipital) lobu (`brain.occipital`)|Dolu doku|Arka kafa (oksipital) lobu: içi → Görme yolu → Bölümleri → Korteks (gri cevher) → Altındaki beyaz cevher → Piramidal nöron → Sinaps → Sinyal ve nörotransmitter|Simülasyon · noron|
|İnsula (`brain.insula`)|Dolu doku|İnsula: içi → Vücudun içini hissetmek → Bölümleri → Korteks (gri cevher) → Altındaki beyaz cevher → Piramidal nöron → Sinaps → Sinyal ve nörotransmitter|Simülasyon · noron|
|Limbik sistem (`brain.limbic`)|Dolu doku|Limbik halkanın içi → Duygu ve bellek devresi → Stres yanıtı → Bölümleri → Nöron|Simülasyon · noron|
|Hipokampus (`brain.hippocampus`)|Dolu doku|Hipokampus: içi → Anının yolu → Bellek kaydı → Bölümleri → Gri cevher dokusu → Piramidal nöron (CA1) → Sinyal|Simülasyon · noron|
|Amigdala (`brain.amygdala`)|Dolu doku|Amigdala: içi → Tehlike sinyali → Stres ekseni → Bölümleri → Gri cevher dokusu → Nöron → Sinyal|Simülasyon · noron|
|Talamus (`brain.thalamus`)|Dolu doku|Talamus: içi → Duyu aktarma → Uyanıklık ve dikkat → Bölümleri → Gri cevher dokusu → Nöron → Sinyal|Simülasyon · noron|
|Bazal çekirdekler (`brain.basal-nuclei`)|Dolu doku|Bazal çekirdekler: içi → Hareket döngüsü → Dopamin → Bölümleri → Gri cevher dokusu → Nöron → Sinyal|Simülasyon · noron|
|Beyin karıncıkları (ventriküller) (`brain.ventricles`)|Lümen|Karıncığın içi → Beyin-omurilik sıvısı → Üretim: koroid pleksus → BOS akışı → Karıncık duvarı → Ependim hücresi|Özel sahne belirtilmemiş|
|Korpus kallozum (`brain.corpus-callosum`)|Dolu doku|Korpus kallozumun içi → Sağdan sola, soldan sağa → Bölümleri → Beyaz cevher dokusu → Oligodendrosit → Miyelin|Simülasyon · noron|
|Beyin zarları ve beyin çevresi (`brain.meninges`)|Dolu doku|Zarların arası → Subaraknoid boşlukta BOS → Beyin damarlarının yolu → Üç zar → Dura mater → Araknoid → Pia mater|Özel sahne belirtilmemiş|
|Orta beyin (`brain.midbrain`)|Dolu doku|Orta beyin: içi → Yukarı–aşağı yollar → Dopamin ve göz hareketleri → Bölümleri → Gri cevher dokusu → Nöron → Sinyal|Simülasyon · noron|
|Pons (köprü) (`brain.pons`)|Dolu doku|Pons (köprü): içi → Beyinciğe köprü → Solunum ve yüz → Bölümleri → Gri cevher dokusu → Nöron → Sinyal|Simülasyon · noron|
|Soğancık (medulla oblongata) (`brain.medulla`)|Dolu doku|Soğancık (medulla oblongata): içi → Çaprazlaşma → Yaşamsal merkezler → Bölümleri → Gri cevher dokusu → Nöron → Sinyal|Simülasyon · noron|
|Willis halkası ve beyin arterleri (`vessel.circle-of-willis`)|Damar|Arterin içi → Kan: oksijen ve glukoz → Halkanın işi → Kan-beyin bariyeri → Duvarı incele → Endotel → LDL ve damar duvarı|Simülasyon · damar|
|Kalp (`heart`)|Odacık|Kalbin içi: dört odacık → Sağ atriyum → Triküspit kapak → Sağ ventrikül → Pulmoner kapak → Akciğer → Sol atriyum → Mitral kapak → Sol ventrikül → Aort → Sistemik dolaşım → Duvarı incele: endokard → miyokard → epikard → Endokard → Miyokard → Epikard → Kalp kas hücresi → Sarkomer → Aktin / miyozin → ATP|Simülasyon · kalpkasi, Simülasyon · sarkomer|
|Atriyum (kulakçık) (`ic.atrium`)|Lümen|Atriyumun içi → İçerik: kan → Atriyal kasılma → Ventriküle geçiş → Duvarı incele|Özel sahne belirtilmemiş|
|Ventrikül (karıncık) (`ic.ventricle`)|Lümen|Ventrikülün içi → İçerik: kan → Sistol ve diyastol → Çıkış → Duvarı incele → Kalp kas hücresi|Simülasyon · kalpkasi|
|Kalp kapakları (`heart.valves`)|Odacık|Kapakların yapısı → Açılma ve kapanma → Yaprakçık dokusu|Özel sahne belirtilmemiş|
|Aort (`vessel.aorta`)|Damar|Damarın içi: lümen → Kan akışı → Kan hücreleri → Duvarı incele → Endotel → Düz kas ve elastik lifler → LDL ve damar duvarı|Simülasyon · damar|
|Arter (atardamar) (`ic.artery`)|Damar|Damarın içi: lümen → Kan akışı → Kan hücreleri → Duvarı incele → Endotel → Düz kas → Endotel hücresi → LDL ve damar duvarı|Simülasyon · damar|
|Arteriyol (`ic.arteriole`)|Damar|Damarın içi: lümen → Kan akışı → Kan hücreleri → Duvarı incele → Düz kas|Özel sahne belirtilmemiş|
|Kılcal damar (`ic.capillary`)|Damar|Kılcalın içi → Tek sıra alyuvar → Madde alışverişi → Duvarı incele → Endotel hücresi|Simülasyon · kan|
|Venül (`ic.venule`)|Damar|Damarın içi: lümen → Kan akışı → Kan hücreleri → Duvarı incele → Akyuvar geçişi|Özel sahne belirtilmemiş|
|Ven (toplardamar) (`ic.vein`)|Damar|Damarın içi: lümen → Kan akışı → Kan hücreleri → Ven kapakçıkları → Duvarı incele → Endotel|Şematik atlas · ven-duvari|
|Akciğer damarları (`ic.pulmonary-vessels`)|Damar|Pulmoner arterin içi → Kan akışı: kalpten akciğere → Kan hücreleri → Alveol kılcallarında gaz değişimi → Duvarı incele → Endotel|Simülasyon · damar|
|Burun (`ic.nose`)|Lümen|Burnun içi → Hava → Burun boşluğuna → Yüzeyi incele|Şematik atlas · solunum-yolu|
|Burun boşluğu (`ic.nasal-cavity`)|Lümen|Burun boşluğunun içi → Hava ve mukus → Mukosiliyer temizlik → Geniz ve yutak → Duvarı incele → Silli epitel hücresi|Şematik atlas · solunum-yolu|
|Gırtlak (larenks) (`ic.larynx`)|Lümen|Gırtlağın içi → Hava → Ses ve koruma → Trakeaya → Duvarı incele|Özel sahne belirtilmemiş|
|Trakea (nefes borusu) (`airways.trachea`)|Lümen|Trakeanın içi → Hava ve mukus → Mukosiliyer yürüyen bant → Bronşlara → Duvarı incele → Solunum epiteli → Silli hücre|Şematik atlas · solunum-yolu|
|Bronş (`airways.main-bronchi`)|Lümen|Bronşun içi → Hava → Dallanma → Duvarı incele|Şematik atlas · solunum-yolu|
|Bronşiyol (`airways.bronchioles`)|Lümen|Bronşiyolün içi → Hava → Çap ayarı → Alveollere → Duvarı incele|Özel sahne belirtilmemiş|
|Alveol (`tissue.alveolus`)|Lümen|Alveolün içi → İçerik: hava → Gaz değişimi: O₂ → kan, CO₂ → alveol → Duvarı incele → Tip I pnömosit → Tip II pnömosit → Kapiller endotel → Sürfaktan|Simülasyon · alveol|
|Akciğer (`lungs`)|İletim yolu|Hava → Trakea → Bronş → Bronşiyol → Alveol → Alveol–kılcal damar: gaz değişimi → Loblar ve plevra → Alveol duvarı → Tip I pnömosit → Tip II pnömosit → Kapiller endotel → Sürfaktan|Simülasyon · alveol|
|Kemik (`ic.bone`)|Dolu doku|Kemiğin içi → Kanlanma → Yenilenme → İlik → Osteon|Simülasyon · osteon|
|Kemik iliği (`ic.bone-marrow`)|Dolu doku|İliğin içi → Sinüzoidler ve kana çıkış → Alyuvar yapımı → Hücre soyları → İlik dokusu|Simülasyon · ilik|
|Eklem (`ic.joint`)|Lümen|Eklem boşluğunun içi → Sinoviyal sıvı → Hareket → Kapsülü incele|Şematik atlas · eklem-kikirdagi|
|Kıkırdak (`ic.cartilage`)|Dolu doku|Kıkırdağın içi → Beslenme → Katmanlar → Kondrosit|Şematik atlas · eklem-kikirdagi|
|Tendon (kiriş) (`ic.tendon`)|Dolu doku|Tendonun içi → Kuvvet aktarımı → Tenosit|Özel sahne belirtilmemiş|
|Bağ (ligament) (`ic.ligament`)|Dolu doku|Bağın içi → Eklemi sabitleme → Fibroblast|Özel sahne belirtilmemiş|
|Kas (`skeletal-muscle`)|Dolu doku|Kasın içi → Kanlanma → Kasılma → Glukoz kullanımı → Kas lifi → Sarkomer → Aktin ve miyozin|Simülasyon · sarkomer|
|Kas lifi (`cell.skeletal-myocyte`)|Dolu doku|Lifin içi → Uyarının yayılması → Sarkomer → Aktin–miyozin|Simülasyon · sarkomer|
|Rahim (uterus) (`uterus`)|Lümen|Rahim boşluğu → İçerik → Döngüsel değişim → Bağlantılar → Duvarı incele → Endometrium → Miyometrium → Endometrial stroma hücresi|Şematik atlas · rahim|
|Endometrium (`tissue.endometrium`)|Dolu doku|Endometriumun içi → Döngü → Bez hücresi|Özel sahne belirtilmemiş|
|Miyometrium (`tissue.myometrium`)|Dolu doku|Kasın içi → Kasılma → Düz kas dokusu|Özel sahne belirtilmemiş|
|Yumurtalık (`ovaries`)|Dolu doku|Yumurtalığın içi → Kanlanma → Folikül gelişimi ve yumurtlama → Korteks → Folikül → Granüloza hücresi → Östradiol|Simülasyon · ovaryum|
|Fallop tüpü (`fallopian-tubes`)|Lümen|Tüpün içi → İçerik → Taşınma → Duvarı incele → Silli tüp hücresi|Şematik atlas · tuba|
|Serviks (rahim ağzı) (`uterus.cervix`)|Lümen|Kanalın içi → Servikal mukus → Bağlantı → Duvarı incele|Özel sahne belirtilmemiş|
|Vajina (`vagina`)|Lümen|Vajinanın içi → İçerik ve ortam → Bağlantı → Duvarı incele|Şematik atlas · vajina|
|Testis (`testes`)|Dolu doku|Testisin içi → Tübül lümeni → Sperm üretimi → Çıkış → Tübül duvarı|Simülasyon · testis|
|Epididim (`ic.epididymis`)|Lümen|Kanalın içi → İçerik: spermler → İlerleme → Duvarı incele|Özel sahne belirtilmemiş|
|Vas deferens (`ic.vas-deferens`)|Lümen|Kanalın içi → İçerik: spermler → Güçlü peristaltizm → Duvarı incele|Şematik atlas · erkek-uretim-yolu|
|Prostat (`prostate`)|Dolu doku|Prostatın içi → Salgı → Bölgeler → Bez dokusu → Luminal hücre|Şematik atlas · prostat|
|Göz (`eyes`)|İletim yolu|Işık → Kornea → Ön kamara → Lens → Vitreus → Retina → Fotoreseptör → Bipolar hücre → Gangliyon hücresi → Optik sinir → Beyin → Retina katmanları → Fotoreseptör hücresi → Fototransdüksiyon|Simülasyon · retina|
|Retina (`eyes.retina`)|Dolu doku|Retinanın içi → Sinyal yönü → Katmanlar → Fotoreseptör → Fototransdüksiyon|Simülasyon · retina|
|Kulak (`ear`)|İletim yolu|Dış kulak → Kulak yolu → Timpanik membran → Malleus → İnkus → Stapes → Koklea → Baziler membran → Corti organı → Tüy hücresi → İşitme siniri → Corti organı dokusu → İç tüy hücresi → Stereosilya → Mekanik duyarlı kanal|Simülasyon · koklea|
|Kulak yolu (`ear.canal`)|Lümen|Kulak yolunun içi → İçerik: hava ve kulak kiri → Ses dalgası → Duvarı incele|Özel sahne belirtilmemiş|
|Kulak zarı (timpanik membran) (`ear.eardrum`)|İletim yolu|Zarın yapısı → Titreşim → Katmanlar|Özel sahne belirtilmemiş|
|Orta kulak (`ear.middle`)|Lümen|Orta kulağın içi → Hava → Kemikçik zinciri → Duvarı incele|Özel sahne belirtilmemiş|
|Koklea (`ear.cochlea`)|Lümen|Kokleanın içi → Perilenf ve endolenf → Sıvı dalgası → Baziler membran → Corti organı → Tüy hücresi → Mekanik kanallar|Simülasyon · koklea|
|Vestibüler sistem (denge) (`ear.vestibule`)|Lümen|Kanalların içi → Endolenf ve kristaller → Dönme ve eğim → Krista ve makula → Vestibüler tüy hücresi|Özel sahne belirtilmemiş|
|Deri (`skin`)|Dolu doku|Derinin içi → Kanlanma ve ısı → D vitamini yapımı → Katmanlar → Deri dokusu|Simülasyon · deri|
|Epidermis (`ic.epidermis`)|Dolu doku|Epidermisin içi → Yenilenme → Katmanlar → Keratinosit|Simülasyon · deri|
|Dermis (`ic.dermis`)|Dolu doku|Dermisin içi → Damarlar → Fibroblast|Simülasyon · deri|
|Hipodermis (deri altı) (`ic.hypodermis`)|Dolu doku|Hipodermisin içi → Enerji deposu → Yağ hücresi|Özel sahne belirtilmemiş|
|Kıl folikülü (`ic.hair-follicle`)|Lümen|Folikülün içi → İçerik → Büyüme döngüsü → Duvarı incele|Simülasyon · deri|
|Ter bezi (`ic.sweat-gland`)|Lümen|Bezin içi → Ter → Isı ayarı → Duvarı incele|Özel sahne belirtilmemiş|
|Yağ bezi (`ic.sebaceous-gland`)|Dolu doku|Bezin içi → Holokrin salgı → Sebosit|Özel sahne belirtilmemiş|
|Ağız (`ic.mouth`)|Lümen|Ağız boşluğu → İçerik: besin ve tükürük → Çiğneme ve lokma → Yutmanın başlaması → Ağız duvarı|Özel sahne belirtilmemiş|
|Diş (`ic.tooth`)|Dolu doku|Dişin içi: mine → dentin → pulpa → Pulpa odası ve kök kanalı → Kanlanma ve sinir → Duyu: dentin tübüllerinden sinire → Mineral ve yenilenme → Katmanları incele: mine · dentin · pulpa → Odontoblast|Özel sahne belirtilmemiş|
|Dil (`ic.tongue`)|Dolu doku|Dilin içi: kas dokusu → Hareket → Tat tomurcukları → Kas lifi|Simülasyon · sarkomer|
|Yutak (farinks) (`ic.pharynx`)|Lümen|Yutağın içi → İçerik: hava ve lokma → Yutma refleksi → Yutak duvarı|Şematik atlas · bademcik|
|Yemek borusu (`esophagus`)|Lümen|Yemek borusunun içi → İçerik: lokma → Peristaltizm → Alt sfinkter ve mideye geçiş → Duvarı incele|Şematik atlas · yemek-borusu|
|Mide (`stomach`)|Lümen|Midenin içi → İçerik: yemek → Mekanik karıştırma → Asit → Pepsin → İç faktör ve B12 → Kimus → duodenum → Duvarı incele → Mide mukozası ve bezleri → Parietal hücre → İç faktör|Simülasyon · mide|
|İnce bağırsak (`small-intestine`)|Lümen|Lümen: bağırsak tüpünün içi → İçerik: kimus, sıvı ve mukus → Hareket: segmentasyon ve peristaltizm → Sindirim → Emilim → Bölge seç: duodenum · jejunum · ileum → Duvarı incele → Mukoza → Villus → Enterosit → Mikrovillus (fırçamsı kenar) → Moleküler taşıma|Simülasyon · villus|
|Duodenum (`small-intestine.duodenum`)|Lümen|Duodenumun içi → İçerik: asitli kimus + safra + pankreas suyu → Karıştırma → Demir emilimi → Jejunuma geçiş → Duvarı incele → Villus → Enterosit|Simülasyon · villus|
|Jejunum (`small-intestine.jejunum`)|Lümen|Jejunumun içi → İçerik → Hareket → Emilim → İleuma geçiş → Duvarı incele → Villus → Enterosit|Simülasyon · villus|
|İleum (`small-intestine.ileum`)|Lümen|İleumun içi → İçerik → Hareket → B12 emilimi → Safra asitleri geri emilimi → Kalın bağırsağa geçiş → Duvarı incele → Villus → Enterosit|Simülasyon · villus|
|Kalın bağırsak (`large-intestine`)|Lümen|Kalın bağırsağın içi → İçerik → Hareket: segmental ve peristaltik → Su ve elektrolit geri emilimi → Mikrobiyota ile etkileşim → İçeriğin yoğunlaşması ve dışkı oluşumu → Dışkı → rektum → Bölümler → Duvarı incele → Kalın bağırsak mukozası → Kript → Epitel → Kolonosit → Kısa zincirli yağ asitleri|Şematik atlas · kalin-bagirsak|
|Rektum (`large-intestine.rectum`)|Lümen|Rektumun içi → İçerik: dışkı → Dışkılama refleksi → Duvarı incele|Özel sahne belirtilmemiş|
|Anal kanal (`ic.anal-canal`)|Lümen|Anal kanalın içi → İçerik: dışkı ve mukus → Geçiş → Duvarı incele|Özel sahne belirtilmemiş|
|Safra kesesi (`gallbladder`)|Lümen|Kesenin içi → İçerik: safra → Yoğunlaştırma → Kasılma → Duvarı incele|Şematik atlas · safra-kesesi|
|Safra yolları (`gallbladder.bile-ducts`)|Lümen|Kanalın içi → İçerik: safra → Akış → Duvarı incele|Özel sahne belirtilmemiş|
|Pankreas (`pancreas`)|Dolu doku|Pankreasın içi: parankim → Kanlanma → Enzim salgısı → Hormon salgısı → Fonksiyonel bölgeler → Asinus → Asiner hücre → Amilaz ve lipaz|Şematik atlas · pankreas-asinus|
|Pankreas kanalları (`ic.pancreatic-ducts`)|Lümen|Kanalın içi → İçerik: pankreas suyu → Akış → Duvarı incele|Özel sahne belirtilmemiş|
|Karaciğer (`liver`)|Dolu doku|Karaciğerin içi: parankim → Çift kanlanma → Loblar ve segmentler → Lobül → Portal üçlü → Sinüzoid: kan akışı → Hepatosit → Safra: hepatosit → kanalcık → kanal → Metabolizma|Simülasyon · lobul|
|Hipofiz (`pituitary`)|Dolu doku|Hipofizin içi → Portal kan akışı → Hormon salgısı → Bez dokusu|Şematik atlas · hipofiz|
|Tiroid (`thyroid`)|Dolu doku|Tiroidin içi → Kanlanma → Hormon yapımı → Tiroid folikülü|Simülasyon · folikul|
|Paratiroid (`ic.parathyroid`)|Dolu doku|Paratiroidin içi → Kalsiyumu algılama → Esas hücre|Özel sahne belirtilmemiş|
|Böbreküstü bezi (adrenal) (`adrenals`)|Dolu doku|Bezin içi → Kan akışı → Hormonlar → Katmanlar|Şematik atlas · bobrek-ustu|
|Pankreas adacıkları (`pancreas.endocrine`)|Dolu doku|Adacığın içi → Kan akışı → Kan şekerine yanıt → Adacık dokusu → Beta hücresi → İnsülin|Simülasyon · adacik|
|Gonadlar (`ic.gonads`)|Dolu doku|Gonadın içi → Hormon ekseni → Kanlanma ve hormonun dolaşıma çıkışı → Üreme hücresi yapımı → Hormon üreten hücreler|Özel sahne belirtilmemiş|
|Beyin (`brain`)|Dolu doku|Beynin içi: gri ve beyaz cevher → Karıncıklar ve beyin-omurilik sıvısı → Kanlanma → Hemisfer → Lob → Derin yapılar → Korteks → Beyaz cevher → Nöron ağı → Sinaps → Nörotransmitter → Sinyal|Simülasyon · noron|
|Korteks (beyin kabuğu) (`ic.cerebral-cortex`)|Dolu doku|Korteksin içi → Sütunlar ve bilgi akışı → Altı katman → Piramidal nöron → Sinaps|Simülasyon · noron|
|Beyaz cevher (`brain.white-matter`)|Dolu doku|Beyaz cevherin içi → Sinyal yolları → Beyaz cevher dokusu → Oligodendrosit → Miyelin|Simülasyon · noron|
|Beyin sapı (`brain.brainstem`)|Dolu doku|Beyin sapının içi → Yaşamsal merkezler → Yukarı ve aşağı yollar → Bölümler → Nöron|Simülasyon · noron|
|Beyincik (serebellum) (`brain.cerebellum`)|Dolu doku|Beyinciğin içi → Koordinasyon → Korteks katmanları → Purkinje hücresi|Simülasyon · noron|
|Omurilik (`spinal-cord`)|Dolu doku|Omuriliğin içi → Sinyal yolları → Refleks yayı → Motor nöron|Simülasyon · noron|
|Periferik sinir (`nerves`)|Dolu doku|Sinirin içi → Sinyal iletimi → Kılıflar → Miyelinli akson → Miyelin ve B12|Simülasyon · noron|
|Sinaps (`sub.synapse`)|Dolu doku|Sinapsın içi → Salınım → Sinaptik kesecikler → Nörotransmitter → alıcı → Yeni sinyal|Simülasyon · noron|
|Böbrek (`kidneys`)|Dolu doku|Böbreğin içi: parankim → Kan akışı → Filtrasyon → Geri emilim → Salgılama → İdrar → Korteks → Medulla → Nefron → Glomerül ve Bowman → Proksimal tübül → Henle kulpu → Distal tübül → Toplayıcı kanal → Podosit → Akuaporin-2|Simülasyon · nefron|
|Nefron (`tissue.nephron`)|Lümen|Tübülün içi → İçerik: süzüntü → Geri emilim ve salgılama → Toplayıcı kanala → Duvarı incele → Proksimal tübül hücresi → Akuaporin-2|Simülasyon · nefron|
|Böbrek havuzu (`urinary-tract.renal-pelvis`)|Lümen|Havuzun içi → İdrar → İleri itme → Duvarı incele|Özel sahne belirtilmemiş|
|Üreter (`urinary-tract.ureter`)|Lümen|Üreterin içi → İdrar → Peristaltizm → Duvarı incele|Özel sahne belirtilmemiş|
|Mesane (`urinary-tract.bladder`)|Lümen|Mesanenin içi → İçerik: idrar → Dolma → Boşaltma (işeme) → Duvarı incele → Şemsiye hücreleri|Şematik atlas · mesane|
|Üretra (`urinary-tract.urethra`)|Lümen|Üretranın içi → İdrar → Sfinkterler → Duvarı incele|Özel sahne belirtilmemiş|
