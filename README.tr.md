# Life Blueprint Project

[English](README.md) · **Türkçe**

**Hayatını planladığın tek, sade defter; ilk bölümü paran.** Açılınca tek bir cevap verir: maaşa kadar
sıkışmadan bugün ne kadar harcayabilirsin.

**[Canlı programı aç](https://life-blueprint-project.onrender.com)**, kullanıcı adı ve şifre: `demo`

![Bugün ekranı: bugün rahatça harcanabilecek tutar, önümüzdeki 30 günün bakiye çizgisi, yaklaşan ödemeler, son hareketler ve hesaplar.](docs/screenshots/today.png)

Program Türkçe ve İngilizce konuşur, tarayıcının diline uyar. Görseller İngilizce ekrandan; içindeki bütün
veriler uydurmadır.

## Neden

Bütçe programlarının çoğu geriye bakar, harcadığını sıralar. Bu program geçmişle planı aynı çizgiye koyar:
gelecek maaş, ayın 1'indeki kira, altı taksitin dördüncüsü. Hepsinden tek ve dürüst bir sayı çıkarır.
Gelmemiş para hiçbir zaman sayılmaz.

## Nereye gidiyor

Gelişen bir proje. Aşağıdakilerin hepsi bugün çalışıyor. Sırada notlar ve hayatın geri kalanının planı
var: para, plan ve fikirler, kâğıt bir ajandadaki gibi tek yerde.

## Bugün ne yapar

### Tek satırda yaz

`market 350` ya da `kk kahve 90 dün` yaz, Enter'a bas; sıra önemli değil. Başına `+` koyarsan gelir olur.
Yazdıkça alttaki parçalar dolar, istersen her birini elle seçersin.

### Olanı ve geleceği yan yana gör

![Hareketler ekranı, koyu tema: üstte günler, solda olanlar, sağda gelecek ödemeler.](docs/screenshots/activity-dark.png)

Planlı ödemeyi "olanlar"a bırak, ödensin; güne bırak, taşınsın; hesaba bırak, ödeme yolu değişsin. Her
sürüklemenin tıklayarak yapılan bir yolu da var ve hemen geri alınır. Tekrarlayan ödemeler ve taksitler
(4/6) aynı listededir.

### Neye ne kadar kaldığını bil

![Bütçe ekranı: her zarfta kalan tutar, plana yetmeyen iki zarf işaretli, yanda iki birikim hedefi.](docs/screenshots/budget.png)

Her kategorinin aylık bir zarfı ve tek bir sayısı var: kalan. Sıkışan zarf öne gelir. Birikim hedefi aylık
tutarı hesaplar, istersen aktarımları da planlar.

### İstediğinde geriye bak

![Rapor ekranı: giren ve çıkan para, günlük harcama çubukları, paranın nereye gittiği.](docs/screenshots/reports.png)

Aylık ve yıllık rapor, geçen ayın aynı günleriyle karşılaştırmalı. Kredide kalan taksitler sayılır;
arkadaşının sana borcu kendi parandan ayrı durur.

### Para, borç ve maaş, kendi dilinde

Menü çalışan birinin sorularına göre: **Cüzdanım** nakit, banka ve birikimi tutar; **Borçlarım** kartları,
kredileri ve kişileri — borç eksi işaretsiz yazılır, kredinin taksitleri sonradan düzeltilebilir (tutar,
kalan sayı, tarih, ödeme hesabı). **Maaşım** ayın hak edilenini hesaplar (aylık, günlük ya da saatlik
maaş, mesai, ücretsiz izin) ve alınan maaş ve avanslarla yan yana koyar; **Mesai ve İzin** saatler,
mesai ve izinler için bir ay takvimi. Aldığın avans, beklenen maaştan düşülür; gerçekten ne geleceğini
görürsün. **Günlüğüm** günlük notları ve hayat, kariyer planlarını tutar.

### İstediğin zaman aralığı

Rapor bu ay, geçen ay, son 30, 60, 90 gün, bu yıl, son 1, 2, 3 yıl ya da seçtiğin herhangi bir aralıkla
açılır; istediğin ay ya da yıl, burada ve Hareketlerim'de tek tık uzakta.

### Her cihazda, internet olsa da olmasa da

![Üç telefon ekranı: Bugün, Bütçe ve koyu temada Hareketler.](docs/screenshots/phones.png)

- **Her yerde aynı defter.** Telefon, laptop, masaüstü. İnternetsiz yaptığın değişiklik bağlantı gelince
  gider; aynı kaydı iki cihaz değiştirdiyse sonraki kalır.
- **Telefona kurulur.** Ana ekrana ekle; ilk açılıştan sonra internetsiz de açılır.
- **Gizli.** Takip yok, reklam yok. Ekranını birine gösterirken tek düğmeyle bütün tutarlar bulanıklaşır.
- **Senin.** Sunucu da senin; her şeyin yedeği tek tıkla iner.

Ayrıca: komut penceresi (Ctrl K), açık ve koyu tema, 11 para birimi, kendi
kalemlerin ve her ekranda yapılabilen her şeyi örnekleriyle listeleyen bir “?”.

## Bilgisayarında çalıştır

[Node.js](https://nodejs.org/) 22.18 ya da yenisi gerekir.

```bash
git clone https://github.com/emirdnz/life-blueprint-project.git
cd life-blueprint-project
npm ci        # paketleri kurar
npm run dev   # programı http://localhost:5180 adresinde açar
```

http://localhost:5180 adresini aç, `demo` / `demo` ile gir. Demo yalnız tarayıcında durur, sunucuya gitmez.

**Kendi defterin için** ikinci bir terminalde sunucuyu başlat:

```bash
npm run dev:api
```

Veritabanı kurman gerekmez. Ekrana bir kurulum bağlantısı yazar; bir kez aç, adını ve şifreni belirle.

## Kendi sunucuna kur

Program statik bir site, sunucusu Postgres veritabanlı küçük bir Node servisidir. Canlı sürüm Render ve
Neon'un ücretsiz planlarında çalışır. Ayarların tablosu ve üç adım: [Self-hosting](README.md#self-hosting).

## Nasıl yapıldı

React 19, TypeScript, Vite 8 ve Tailwind CSS 4; cihazda IndexedDB, sunucuda Hono ve Postgres. Ekranlar
cihazın kendi veritabanıyla çalışır, interneti beklemez. Tutarlar kuruş olarak tam sayı saklanır, yuvarlama
hatası olmaz. Kararların nedenleri: [docs/design.md](docs/design.md) (İngilizce).

## Lisans

[MIT](LICENSE)
