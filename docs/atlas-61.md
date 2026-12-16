# 1.0.61 atlas girişleri

Kaynak: apps/web/src/__tests__/routeCoverage.test.ts. Tur dışındaki satırlar mevcut iç yapılara yönlenir. Aynı hedefi paylaşan yapılar bağımsız model sayılmaz.

|Seçim|Hedef|Giriş|
|---|---|---|
|heart|heart|tur|
|coronary-arteries|ic.artery|vessel|
|aorta|vessel.aorta|vessel|
|carotid-arteries|ic.artery|vessel|
|pulmonary-vessels|ic.pulmonary-vessels|vessel|
|veins|ic.vein|vessel|
|renal-vessels|ic.artery|vessel|
|abdominal-vessels|ic.artery|vessel|
|eye-vessels|ic.artery|vessel|
|lungs|lungs|tur|
|airways|airways.trachea|lumen|
|diaphragm|diaphragm|parenchyma|
|liver|liver|tur|
|gallbladder|gallbladder|lumen|
|pancreas|pancreas|parenchyma|
|stomach|stomach|lumen|
|esophagus|esophagus|lumen|
|small-intestine|small-intestine|lumen|
|large-intestine|large-intestine|lumen|
|kidneys|kidneys|tur|
|urinary-tract|urinary-tract.bladder|lumen|
|prostate|prostate|parenchyma|
|brain|brain|parenchyma|
|hypothalamus|ic.hypothalamus|parenchyma|
|pineal|ic.pineal|parenchyma|
|spinal-cord|spinal-cord|parenchyma|
|nerves|nerves|parenchyma|
|eyes|eyes|pathway|
|ear|ear|tur|
|limb-vessels|ic.artery|vessel|
|bones|ic.bone|parenchyma|
|joints|ic.joint|lumen|
|mouth|ic.mouth|lumen|
|knee|ic.joint|lumen|
|skeletal-muscle|skeletal-muscle|parenchyma|
|spleen|spleen|parenchyma|
|thymus|ic.thymus|parenchyma|
|tonsils|ic.tonsil|parenchyma|
|lymph-node|ic.lymph-node|parenchyma|
|skin|skin|parenchyma|
|thyroid|thyroid|parenchyma|
|pituitary|pituitary|parenchyma|
|adrenals|adrenals|parenchyma|
|testes|testes|parenchyma|
|male-genitals|ic.vas-deferens|lumen|
|ovaries|ovaries|tur|
|uterus|uterus|lumen|
|fallopian-tubes|fallopian-tubes|lumen|
|vagina|vagina|lumen|
|breasts|ic.breast|parenchyma|

Paylaşılan doku atlası large-intestine/mucosa, large-intestine/crypt, large-intestine/epithelium, large-intestine/colonocyte, large-intestine/scfa, pancreas/acinus, pancreas/acinar, pancreas/enzymes, airways.trachea/epithelium, airways.trachea/ciliated, urinary-tract.bladder/umbrella, pituitary/tissue, adrenals/layers, fallopian-tubes/ciliated, prostate/gland, prostate/luminal, ic.cartilage/layers, ic.cartilage/chondrocyte, spleen/red-pulp, spleen/white-pulp, spleen/lymphocyte, ic.thymus/tissue, ic.thymus/t-cell, ic.tonsil/tissue, ic.tonsil/lymphocyte, ic.pineal/cell, ic.breast/tissue, ic.breast/cell
