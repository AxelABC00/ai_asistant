# AI Asistan Workspace6

Offline, case-specific brain tumor MRI clinical decision-support prototype.

Bu proje, beyin tumoru MRI vakalarini uc ana amaca hizmet edecek sekilde isler:

1. Segmentasyon ciktisini olculebilir ve izlenebilir metriklere donusturmek
2. Bu metrikleri atlas-destekli anatomik aciklamalarla zenginlestirmek
3. Deterministic guvenlik katmani uzerinden QA ve rapor taslagi uretmek

Sistem bir tani motoru degildir. Tersine, segmentasyon temelli bulgulari klinik olarak daha okunabilir ama yine de izlenebilir bir karar-destek akisina baglayan offline bir prototiptir.

## 1. Problem Tanimi

Ham segmentasyon maskesi tek basina klinik kullanim icin yeterli degildir. Bir maskenin:

- toplam tumoral burden'i ne kadar?
- kac lezyon grubu var?
- hangi komponent baskin?
- hangi anatomik bolgede yogunlasiyor?
- bu bilgiler raporda ve sorucevap akisinda nasil guvenli sekilde sunulmali?

sorularina cevap verebilmesi gerekir.

Bu proje bu boslugu doldurmak icin tasarlanmistir. Temel fikir:

`MRI + segmentation -> quantitative metrics -> anatomy-aware descriptors -> grounded QA/reporting`

## 2. Tasarim Hedefleri

Proje asagidaki tasarim hedefleri etrafinda sekillendirilmistir:

- Offline calisma: bulut bagimliligi olmadan yerelde calisabilme
- Case-specific reasoning: cevaplar ve rapor yalnizca ilgili vakaya bagli olsun
- Deterministic truth layer: kritik sayilar koddan gelsin, model uydurmasin
- Explainability: her cevabin dayandigi evidence izlenebilsin
- Clinical safety: tani, tedavi ve prognoz gibi yuksek riskli alanlarda guardrail olsun
- Reproducibility: her kosunun artefaktlari ve fingerprint'i kaydedilsin
- Batch evaluation: birden fazla vaka uzerinde sistematik test yapilabilsin

## 3. Yuksek Seviyeli Mimari

Sistem katmanli bir mimariyle calisir:

1. Veri girisi katmani
2. Segmentasyon katmani
3. Nicel metrik cikarma katmani
4. Atlas-temelli anatomik esleme katmani
5. Structured context ve descriptor katmani
6. Deterministic QA ve rapor cekirdegi
7. Kontrollu LLM narration katmani
8. Evaluation, evidence ve artefact katmani
9. API ve orchestration katmani

Bu ayrim ozellikle iki nedeni destekler:

- Sayisal dogrulugu anlatim katmanindan ayirmak
- LLM kullanilsa bile sistemin cekirdek klinik gercegini kod tabanli tutmak

## 4. Dosya ve Akis Yapisi

Temel klasor akisiniz:

```text
brain_data/                  Ham vaka klasorleri ve NIfTI dosyalari
nnunet_inference_input/      nnUNet inference giris klasoru
output_brain/                Segmentasyon maskeleri
outputs/cases/               Per-case patient context ve context-level artefaktlar
outputs/runs/                Per-case report, QA, evidence, metrics ve eval artefaktlari
ai_assistant/api/            FastAPI endpointleri ve schema katmani
ai_assistant/core/           Cekirdek is mantigi
ai_assistant/eval/           Otomatik kalite ve hata analizi
ai_assistant/harness/        Batch ve per-case orchestration scriptleri
ai_assistant/prompts/        LLM promptlari
```

## 5. End-to-End Veri Akisi

Genel pipeline su sekildedir:

1. `brain_data/` altinda vaka klasorleri kesfedilir
2. Vaka NIfTI dosyalari nnUNet input formatina hazirlanir
3. nnUNet segmentasyon maskesi uretir
4. `patient_context` yapisi kurulur
5. Segmentasyon maskesinden tumoral metrikler cikartilir
6. Lezyonlar atlas uzayina yaklastirilir ve anatomik aciklama uretilir
7. Bu bilgiler descriptor yapisinda toplanir
8. Deterministic rapor ve QA iskeleti olusturulur
9. LLM varsa sadece kontrollu anlatim katmaninda devreye girer
10. Evidence, kalite metrikleri, evaluation ve run metadata diske yazilir

## 6. Methodology

Bu bolum sistemin nasil calistigini katman katman anlatir.

### 6.1 Case Discovery ve Veri Hazirlama

Ilk asama, `brain_data/` altindaki vaka klasorlerini bulmaktir. Her vaka icin FLAIR, T1, T1ce ve T2 gibi MRI sekanslari aranir. Bu kesif mekanizmasi batch pipeline'in girisidir.

Bu asamada sistem:

- vaka kimligini klasor yapisindan alir
- mevcut NIfTI dosyalarini listeler
- DICOM varsa temel metadata okumayi dener
- daha sonra `patient_context` icinde kullanilacak veri ozetini cikarir

Amac, daha segmentasyon olmadan once vakaya ait asgari yapisal baglami olusturmaktir.

### 6.2 Patient Context Construction

`patient_context`, sistemin tum asamalarinda tasinan merkezi veri yapisidir.

Bu yapi sunlari icerir:

- `patient_id`
- `study_id`
- `study_date`
- `modality`
- `findings_structured`
- `segmentation_metrics`
- opsiyonel klinik not veya onceki raporlar

Bu katman iki nedenle kritik:

- QA ve report katmani ayni case context uzerinden calisir
- evidence id'ler dogrudan bu context alanlarina baglanir

Bu tasarim sayesinde sistem "genel medikal bilgi" ile degil, dogrudan o vakaya bagli veriyle konusur.

### 6.3 Segmentation Layer

Segmentasyon asamasi su anda nnUNet tabanli offline bir inference hattina dayanir.

Akis:

1. MRI sekanslari nnUNet icin beklenen input yapisina cevrilir
2. `nnUNetv2_predict_from_modelfolder` ile inference alinir
3. Sonuc maske `output_brain/<case_id>.nii.gz` olarak kaydedilir

Bu asamada proje segmentasyon modelini yeniden egitmekten cok, mevcut segmentasyon ciktisini karar-destek akisina baglamaya odaklanir.

### 6.4 Quantitative Tumor Metrics Extraction

Segmentasyon maskesi uretildikten sonra maskeden sayisal metrikler cikartilir.

Bu katmanin temel amaci, maskeyi raporlanabilir ve sorgulanabilir nicel verilere donusturmektir.

Hesaplanan baslica metrikler:

- toplam tumoral hacim (`total_tumor_volume_mm3`)
- maksimum cap (`max_diameter_mm`)
- etiket bazli hacimler:
  - enhancing
  - nonenhancing
  - edema
- voxel spacing
- lesion list
- merged lesion-group count
- segmented component count

Buradaki onemli tasarim karari sudur:

- `tumor_count`, label bazli component sayisi degil
- Tumor etiketleri once birlestirilir, sonra connected-component ile gercek lezyon grubu sayisi cikarilir
- `segmented_component_count` ayri tutulur

Bu ayrim klinik olarak onemlidir cunku tek heterojen tumoru sahte multifokalite gibi gostermeyi engeller.

Ek olarak:

- kucuk artefaktlari filtrelemek icin `AI_MIN_LESION_VOXELS` esigi kullanilir
- confidence interval benzeri belirsizlik alanlari sonradan eklenir

### 6.5 Lesion-Centric Representation

Her anlamli segment komponenti `lesion_list` icinde ayrica tutulur.

Her lesion girdisi su tur bilgileri icerir:

- `lesion_id`
- `label_name`
- `volume_mm3`
- `max_diameter_mm`
- centroid bilgisi
- anatomy bilgisi

Bu temsil QA motoru ve rapor uretimi icin cok kullanislidir. Ornegin "largest lesion nerede?" veya "dominant component hangisi?" gibi sorular dogrudan bu yapiya dayanir.

### 6.6 Atlas-Backed Anatomical Mapping

Ham centroid koordinati klinik anlatim icin yeterli degildir. Bu nedenle sistem lesion'lari atlas-destekli anatomik bir aciklamaya donusturur.

Bu katman:

- referans MRI'yi MNI uzayina yaklastirmaya calisir
- Harvard-Oxford atlas haritalarini kullanir
- kortikal ve subkortikal etiketleri ornekler
- laterality, lobe, depth ve level gibi alanlar uretir

Sonuc olarak lezyonlar su tipte tanimlanabilir:

- `Left Occipital lobe, subcortical, middle level`
- `Right Frontal lobe near Right Middle Frontal Gyrus, deep white matter`

Bu anatomik aciklama dogrudan dogrulanmis nororadyolojik annotation degildir. Yaklasik, atlas-destekli bir localization katmanidir. Bu nedenle sistem atlas confidence ve registration quality bilgilerini de saklar.

### 6.7 Registration Quality Awareness

Atlas localization yalnizca "bir bolge ismi" dondurmez. Ayni zamanda registration kalitesini de tasir.

Bu kalite sinyalleri:

- registration quality flag
- registration quality score
- normalized cross correlation gibi ozetler
- foreground overlap benzeri yardimci isaretler

Boylece sistem, atlas tabanli localization sonucunu mutlak gercek gibi sunmaz; "approximate and atlas-backed" olarak ele alir.

### 6.8 Structured Descriptor Layer

Tum context ve segmentation bilgisi dogrudan prompt'a gonderilmez. Bunun yerine daha kompakt, klinik olarak anlamli bir `report descriptor` uretilir.

Descriptor su gruplari icerir:

- `case_overview`
- `segmentation_overview`
- `component_profile`
- `dominant_lesion`
- `narrative_hints`
- `safety_constraints`

Bu katmanin amaclari:

- prompt boyutunu kucultmek
- context truncation riskini azaltmak
- LLM'e yalnizca anlamli ozet alanlari vermek
- safety kurallarini prompt seviyesinde tekrar etmek

Bu sayede serbest ve kontrolsuz text generation yerine structure-aware narration elde edilir.

### 6.9 Deterministic Reporting Core

Raporun omurgasi LLM tarafindan degil, deterministic kurallarla uretilir.

Zorunlu bolumler:

- `# Clinical Context`
- `# Findings`
- `# Impression`
- `# Limitations`
- `# Recommendations`
- `# Disclaimer`

Raporun sayisal kismi ve kritik guvenlik alanlari su kaynaklardan gelir:

- patient context
- segmentation metrics
- atlas-backed anatomy
- hard-coded reporting logic

Bu nedenle:

- sayilar model tarafindan uydurulmaz
- segmentation yoksa burden `0` diye yazilmaz
- mass effect ve midline shift dogrudan olculmedigi icin heuristik olarak etiketlenir

### 6.10 Controlled LLM Narration Layer

LLM tamamen devre disi degildir, ancak sinirlandirilmis bir rolde kullanilir.

Su anki politika:

- LLM tum raporu yazmaz
- LLM sadece `Clinical Context` ve `Findings` icin kisa narratif rewrite yapar
- sayisal maddeler deterministic kalir
- prompt tarafinda sadece `FACTS_JSON` ve `REPORT_DESCRIPTOR_JSON` verilir
- `FULL_CONTEXT_JSON` report narration prompt'undan cikartilmistir

Bu tasarim iki sorunu ayni anda cozer:

1. context truncation riskini azaltir
2. LLM'in sayisal dogrulugu bozma riskini sinirlar

Ek guvenlik kurallari:

- no definitive diagnosis
- no treatment recommendation
- no invented values
- histopathology required
- clinical correlation required

LLM ciktisi bu kurallara uymazsa sistem fallback deterministic narratife doner.

### 6.11 Question Answering Methodology

QA motoru hem deterministic hem de kontrollu non-structured cevap uretebilir.

Soru akisinda genel mantik:

1. Soru normalize edilir
2. Intent turu belirlenir
3. Ilgili metrik veya context alani secilir
4. Deterministic cevap olusturulur
5. Gerekirse LLM destekli aciklayici metin eklenir
6. Evidence id'ler cevapla beraber dondurulur

Ozellikle yuksek riskli soru tipleri icin guardrail vardir:

- tani
- tedavi
- kemoterapi
- cerrahi
- prognoz
- cure rate

Bu durumda sistem ya kontrollu red cevabi verir ya da "insufficient evidence" ekseninde kalir.

### 6.12 Evidence Tracking

Sistemin en guclu yanlarindan biri evidence izlenebilirligidir.

Her QA cevabi icin:

- `answer`
- `evidence_ids`
- `confidence`
- `safety_note`

kaydedilir.

Ardindan bu evidence id'lerin context icindeki gercek degerleri de `evidence.json` dosyasina resolve edilir.

Ornek evidence id'ler:

- `ctx:segmentation_metrics.total_tumor_volume_mm3`
- `ctx:segmentation_metrics.max_diameter_mm`
- `ctx:segmentation_metrics.label_volumes_mm3.enhancing`

Bu tasarim, "bu cevap hangi veriye dayandi?" sorusunu dogrudan cevaplar.

### 6.13 Quality Reporting ve Automated Evaluation

Her case calistiginda yalnizca rapor ve QA uretilmez; kalite ve hata artefaktlari da hesaplanir.

Baslica artefaktlar:

- `quality_report.json`
- `metrics.json`
- `eval_summary.json`
- `error_log.json`
- `comparison.json`
- `run_meta.json`

Degerlendirilen bazi boyutlar:

- required sections mevcut mu?
- QA evidence coverage ne kadar?
- unsupported statement rate nedir?
- contradiction var mi?
- lexical diversity ve readability gibi rapor kalite olculeri nasil?

Bu evaluation katmani projeyi basit bir demo olmaktan cikarip olculebilir bir sistem haline getirir.

### 6.14 Comparative Reporting Modes

Sistem tek bir rapor stiline bagli degildir.

Karsilastirma icin farkli reporting setting'leri kullanilabilir:

- conservative
- balanced
- detailed

Bu ayarlar ozellikle sunlarin ne kadar ayrintili yazilacagini etkiler:

- heuristik yorumlar
- confidence interval bilgileri
- narrative density
- multifocality aciklamalari

Sonuc `comparison.json` icinde tutulur.

### 6.15 Run Metadata ve Reproducibility

Her run sonunda `run_meta.json` uretilir.

Bu dosya:

- kullanilan model kimligi
- prompt version
- llm policy
- question set hash'i
- artefact path'leri
- code fingerprint

gibi bilgileri saklar.

Bu sayede ayni vakanin farkli kod veya prompt versiyonlariyla nasil degistigi takip edilebilir.

## 7. API Mimarisi

Sistem FastAPI uzerinden servis edilir.

Temel endpoint'ler:

- `GET /health`
- `POST /report/generate`
- `POST /report/generate-from-case`
- `POST /qa/ask`
- `POST /qa/ask-from-case`

Buradaki mantik sudur:

- `from-case` endpoint'leri diskteki case artefaktlarini yukleyerek calisir
- dogrudan endpoint'ler ise request icinde verilen context ile calisir

Bu ayrim hem servis kullanimini hem batch ve harness senaryolarini destekler.

## 8. Batch ve Harness Calisma Modeli

Toplu kosu senaryosunda sistem su uc asamada calistirilir:

### 8.1 nnUNet Input Hazirlama

```powershell
C:\Users\ABC-5070\Desktop\ai_asistan_workspace6\.venv\Scripts\python.exe -m ai_assistant.harness.prepare_nnunet_inputs
```

### 8.2 Segmentasyon Inference

```powershell
C:\Users\ABC-5070\Desktop\ai_asistan_workspace6\.venv\Scripts\nnUNetv2_predict_from_modelfolder.exe `
  -i C:\Users\ABC-5070\Desktop\ai_asistan_workspace6\nnunet_inference_input `
  -o C:\Users\ABC-5070\Desktop\ai_asistan_workspace6\output_brain `
  -m C:\Users\ABC-5070\Desktop\ai_asistan_workspace6\nnunet_brain `
  -device cpu
```

### 8.3 Context, Report, QA ve Evaluation

```powershell
C:\Users\ABC-5070\Desktop\ai_asistan_workspace6\.venv\Scripts\python.exe -m ai_assistant.harness.run_batch_cases
```

Bu uc asama sonunda sistem her vaka icin tam bir run klasoru olusturur.

## 9. Uretilen Artefaktlar

Her vaka icin `outputs/runs/<case_id>/` altinda tipik olarak su dosyalar bulunur:

- `findings_structured.json`
- `tumor_metrics.json`
- `report_draft.md`
- `qa_results.jsonl`
- `evidence.json`
- `quality_report.json`
- `metrics.json`
- `eval_summary.json`
- `error_log.json`
- `comparison.json`
- `run_meta.json`

Bu artefaktlarin anlami:

- `findings_structured.json`: vaka girdisinin yapisal ozeti
- `tumor_metrics.json`: maskeden turetilen nicel metrikler
- `report_draft.md`: klinik rapor taslagi
- `qa_results.jsonl`: soru-cevap ciktilari
- `evidence.json`: cevaplarin dayandigi context alanlari
- `quality_report.json`: QA kalite ozeti
- `metrics.json`: text kalite metrikleri
- `eval_summary.json`: otomatik degerlendirme ozeti
- `error_log.json`: hata paterni analizi
- `comparison.json`: farkli reporting ayarlarinin karsilastirmasi
- `run_meta.json`: reproducibility ve fingerprint metadata'si

## 10. Guvenlik ve Klinik Sinirlar

Bu sistemin tasariminda en kritik nokta klinik sinirlari acik tutmaktir.

Sistem:

- kesin tani koymaz
- tedavi onermez
- prognoz vermez
- eksik veriyi "0" gibi gostermemeye calisir
- dogrudan olculmeyen alanlari heuristik diye etiketler

Ozellikle:

- `mass effect`
- `midline shift`
- `multifocality` yorumlari

dogrudan radyolojik olcum degilse, bunu acikca belirtir.

## 11. Bu Projede Neden Hibrit Bir Yaklasim Benimsendi?

Sadece template tabanli sistemler guvenli ama mekanik olabilir.
Sadece LLM tabanli sistemler daha akici ama guvenilmez olabilir.

Bu proje hibrit bir cozum benimser:

- truth layer deterministic
- narrative layer kontrollu LLM destekli
- evidence ve guardrails zorunlu

Bu nedenle sistem ne tam serbest generation ne de tamamen sabit template mantigindadir. Aradaki kontrollu alan hedeflenmistir.

## 12. Referans Reposuyla Metodolojik Iliski

Bu proje, "segmentation -> atlas mapping -> JSON -> report generation" fikrini benimser; ancak onu daha urunlesmis ve daha guvenli bir yapiya tasir.

Referans yaklasimdan alinip gelistirilen fikirler:

- segmentation sonrasinda descriptor olusturma
- atlas-backed anlatim
- LLM'i report narration icin kullanma

Bu projede eklenen daha guclu katmanlar:

- case-locked QA
- evidence tracking
- deterministic metrics first
- missing-data handling
- heuristic labeling
- run fingerprinting
- automated evaluation and error analysis

## 13. Sinirlar ve Gelecek Gelistirmeler

Mevcut sinirlar:

- gercek radiology-grade midline shift olcumu yok
- mass effect dogrudan goruntu isleme ile olculmuyor
- klinik not ve onceki rapor entegrasyonu sinirli
- narratif kalite mevcut model kapasitesiyle kisitli

Mantikli sonraki adimlar:

- top-k bolgesel atlas dagilimi eklemek
- region-to-function descriptor katmani eklemek
- visual explainability artefaktlari olusturmak
- longitudinal comparison modulu eklemek
- daha guclu ama hala local bir instruct model ile narratif kaliteyi test etmek

## 14. Hizli Baslatma

### Yeni PC notu

`Start_OneClick.bat` ve `Install_New_PC_OneClick.bat` artik sabit `C:\...` yollarina bagli degildir.

Tercih edilen yerlesim:

- `tools\llama.cpp\llama-server.exe`
- `models\Qwen2.5-7B-Instruct-GGUF\*.gguf`

Isterseniz klasor yerine ortam degiskeni de verebilirsiniz:

```powershell
set LLAMA_SERVER_EXE=C:\somewhere\llama-server.exe
set GGUF_MODEL_PATH=C:\somewhere\model.gguf
```

### Tek tikla calistirma

```powershell
cd <workspace-path>
.\Start_OneClick.bat
```

Masaustu uygulamasini dogrudan acmak icin:

```powershell
cd <workspace-path>
.\Start_Desktop_App_OneClick.bat
```

Windows masaustunde ayrica hazir bir kisayol benzeri launcher da olusturuldu:

- `C:\Users\ABC-5070\Desktop\NeuroLens Desktop App.bat`

Kapatmak icin:

```powershell
.\Stop_OneClick.bat
```

### API'yi manuel baslatma

```powershell
.\.venv\Scripts\python.exe -m uvicorn ai_assistant.api.main:app --host 127.0.0.1 --port 8000
```

OpenAPI docs:

- `http://127.0.0.1:8000/docs`

LLM health:

- `http://127.0.0.1:8080/health`

## 15. Kullanilan Tool ve Teknolojiler

Programlama ve servis katmani:

- Python 3.11
- FastAPI
- Uvicorn
- Pydantic

Goruntu isleme ve medikal veri:

- nnUNetv2
- SimpleITK
- pydicom
- NIfTI tabanli MRI dosya akisi
- Harvard-Oxford atlas assetleri
- MNI152 template

LLM ve inference runtime:

- llama.cpp uyumlu local server
- GGUF model formati
- Qwen2.5-7B instruct/runtime konfigurasyonu

Dil isleme ve yardimci NLP:

- rapidfuzz
- pyspellchecker

Test ve degerlendirme:

- pytest
- custom evaluation and error-analysis modules

## 16. Uyari

Bu sistem yalnizca karar-destek amaclidir.

- tibbi tani araci degildir
- tedavi karari vermez
- kesin tani icin histopatoloji ve klinik korelasyon gerekir
- tum ciktilar uzman klinisyen veya radyolog tarafindan dogrulanmalidir
