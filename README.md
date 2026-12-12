# Planlayıcı

Gün gün yapılacakları takip etmek için sade bir mobil planlayıcı. Görevler, tekrarlar, alt görevler ve hatırlatmalar tamamen telefonda tutulur: hesap, sunucu ya da internet bağlantısı gerekmez.

<p align="center">
  <img src="docs/gorseller/01-bugun.jpg" width="260" alt="Bugün ekranı">
  &nbsp;&nbsp;
  <img src="docs/gorseller/05-koyu-tema.jpg" width="260" alt="Bugün ekranı, koyu tema">
</p>

## Özellikler

- **Bugün ekranı:** Günün görevleri "Dünden kalanlar", "Saatli" ve "Gün içinde" bölümlerinde listelenir.
- **Hafta şeridi:** Gün değiştirme; görevi olan günlerde gri, hepsi bitmiş günlerde yeşil nokta.
- **İlerleme çubuğu:** Günün kaçta kaçının bittiğini gösterir; hepsi bitince "Gün tamam" kartı çıkar.
- **Kategoriler:** İş, Ev, Kişisel ya da kendi eklediğin kategoriler; üstteki çiplerle filtreleme.
- **Öncelik:** "Önemli" görevler kırmızı bayrakla işaretlenir.
- **Tekrarlayan görevler:** Her gün, hafta içi, haftanın belirli bir günü ya da istediğin günler.
- **Alt görevler:** Bir görevi küçük adımlara böl, ilerlemesini satırda gör (ör. `1/3`).
- **Hatırlatmalar:** Saatli görevler için saatinde, 10 dk, 30 dk ya da 1 saat önce bildirim.
- **Kaydırma hareketleri:** Sağa kaydır tamamla, sola kaydır sil; silmeyi birkaç saniye içinde geri alabilirsin.
- **Açık ve koyu tema:** Telefonun tema ayarını izler.

## Nasıl kullanılır

### 1. Günü gör

Uygulama açılınca **Bugün** ekranı gelir.

<img src="docs/gorseller/01-bugun.jpg" width="260" align="right" alt="Bugün ekranı">

- Üstteki **hafta şeridinden** bir güne dokunarak o günün listesine geç. `‹` ve `›` önceki ve sonraki haftaya gider.
- Başka bir gündeyken büyük başlığa dokununca bugüne dönersin.
- **Dünden kalanlar:** Geçmiş günlerden bitirilmemiş görevler burada, ait oldukları tarihle (ör. `11 Ara`) görünür. Birini tamamlarsan bugünün listesine geçer.
- **Saatli** görevler saat sırasıyla, **Gün içinde** olanlar önemliler önce olacak şekilde listelenir.
- Satırdaki küçük simgeler: `⇄` tekrarlayan görev, `🔔` hatırlatma var, `☰ 1/3` alt görev ilerlemesi.

<br clear="right">

### 2. Görev ekle

<img src="docs/gorseller/02-gorev-ekle.jpg" width="260" align="right" alt="Yeni görev paneli">

Sağ alttaki **+** düğmesine dokun. Alttan açılan panelde:

1. **Görev adını** yaz, istersen bir **not** ekle.
2. Bir **kategori** seç ya da **+ Yeni** ile kendi kategorini oluştur.
3. **Öncelik:** Normal ya da Önemli.
4. **Saat:** Boş bırakırsan görev "Gün içinde" bölümüne düşer. Saat yazınca (`1030` yazman yeterli, `:` kendiliğinden gelir) hatırlatma seçenekleri açılır.
5. **Tekrar:** Tekrarlamaz, Her gün, Hafta içi ya da o günün adı (ör. "Her Cmt"). Bir tekrar seçince altta gün düğmeleri (Pzt … Paz) çıkar; bunlarla istediğin günleri tek tek açıp kapatabilirsin.
6. **Alt görevler:** En altta adımları tek tek ekle.
7. **Ekle**'ye dokun.

Görev, o an seçili olan güne eklenir; ileri bir tarihe görev eklemek için önce hafta şeridinden o günü seç.

<br clear="right">

### 3. Tamamla, düzenle, ertele, sil

<img src="docs/gorseller/03-duzenle.jpg" width="260" align="right" alt="Görevi düzenleme paneli">

- **Tamamla:** Soldaki daireye dokun ya da satırı **sağa kaydır**. Aynı hareketle tamamlanmadı durumuna geri alabilirsin.
- **Düzenle:** Satıra dokun. Aynı panel açılır; alt görevleri buradan işaretleyebilirsin.
- **Ertele:** Düzenleme panelindeki **Yarına ertele** görevi ertesi güne taşır. Dünden kalan bir görevde bu düğme **Bugüne taşı** olur.
- **Sil:** Satırı **sola kaydır** ya da paneldeki **Sil**'e dokun. Ekranın altında çıkan **Geri al** ile birkaç saniye içinde vazgeçebilirsin.
- **Tekrarlayan görevi sil:** Panel iki seçenek sunar: **Yalnız bunu sil** ya da **Bunu ve sonraki tekrarları sil**.

<br clear="right">

### 4. Kategoriye göre süz

<img src="docs/gorseller/04-filtre.jpg" width="260" align="right" alt="Kişisel kategorisine süzülmüş liste">

O gün kullanılan kategoriler listenin üstünde çip olarak görünür. Birine dokununca yalnız o kategorinin görevleri ve ilerlemesi kalır. **Tümü** ile filtreyi kaldır. Başka bir güne geçince filtre kendiliğinden sıfırlanır.

<br clear="right">

### 5. Hatırlatmalar

Saatli bir göreve hatırlatma seçtiğinde uygulama ilk seferde bildirim izni ister. İzin vermezsen görev yine kaydedilir ama bildirim gelmez; izni sonradan telefonun ayarlarından açabilirsin. Önümüzdeki iki haftanın hatırlatmaları (tekrarlayan görevler dahil) telefonda kurulur.

## Kurulum

Gerekenler: [Node.js](https://nodejs.org/) (LTS) ve telefonda [Expo Go](https://expo.dev/go).

```bash
git clone https://github.com/msefaayyildiz/planlayici.git
cd planlayici
npm install
npx expo start
```

Terminalde çıkan QR kodu Android'de Expo Go ile, iOS'ta kamera uygulamasıyla okut.

### Android APK üretmek

[EAS](https://docs.expo.dev/build/introduction/) ile telefona doğrudan kurulabilen bir APK alınabilir (Expo hesabı gerekir):

```bash
npx eas-cli@latest build --platform android --profile preview
```

## Geliştirme

```bash
npm run typecheck   # TypeScript kontrolü
npm run lint        # ESLint
```

### Teknolojiler

- [Expo](https://expo.dev/) SDK 58, React Native, TypeScript
- [Expo Router](https://docs.expo.dev/router/introduction/): ekranlar `src/app/` altında
- [expo-sqlite](https://docs.expo.dev/versions/latest/sdk/sqlite/): yerel veritabanı
- [expo-notifications](https://docs.expo.dev/versions/latest/sdk/notifications/): hatırlatmalar
- react-native-gesture-handler ve react-native-reanimated: kaydırma hareketleri ve animasyonlar
- date-fns: tarih hesapları (Türkçe yerel ayar)

### Klasör yapısı

```
src/
  app/          Ekranlar (_layout.tsx, index.tsx = Bugün ekranı)
  components/   TaskRow, TaskSheet, WeekStrip, UndoToast
  db/           Veritabanı şeması, göçler ve görev sorguları
  lib/          Tarih yardımcıları, hatırlatmalar, tema
docs/gorseller/ README'deki ekran görüntüleri
```

Veriler yalnız cihazdaki `planlayici.db` SQLite dosyasında durur; uygulamayı silmek verileri de siler.
