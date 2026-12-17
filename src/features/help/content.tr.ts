import type { HelpContent } from './types';

/** Everything that can be done, screen by screen. A new feature gets its line here too. */
const tr: HelpContent = {
  news: [
    {
      title: 'Günlüğe etiket',
      text: 'Notu yazarken İş, Sağlık, Aile, Para ya da Ders’i seç; listeyi etikete göre süz.',
    },
    {
      title: 'Hedefe adımlar ve birikim',
      text: 'Planlarım’da hedefin okuna bas: adım ekle, tarihini değiştir, Bütçem’deki bir birikimi bağla.',
      examples: ['Kendi atölyemi aç · 3/5 adım · birikim %40'],
    },
    {
      title: 'Hafta sayfası, Bugün’de hatırlatma',
      text: 'Hafta, o haftanın notlarını ve hedeflerini gün gün gösterir. Tarihine 14 gün kalan hedef Bugün’de çıkar.',
    },
    {
      title: 'Ertelenen karta yeni harcama',
      text: 'Kart ödemesini erteledikten sonra karta yazdığın harcama, ertelenen ödemenin gününde beklenir.',
    },
    {
      title: 'Kart ve kişi borcu taksitle',
      text: 'Borcu açıp “Taksitle ödeniyor”u aç, kaç taksit olduğunu yaz. Aylık tutarı boş bırakırsan borcu program böler.',
      examples: ['Kart 6.000 · 6 taksit → ayda 1.000'],
    },
    {
      title: '“Öde” sıradaki taksiti kapatır',
      text: 'Borçlarım’da Öde ya da Tahsil et, bekleyen taksiti ödenmiş yapar; kalan taksit sayısı bir azalır.',
    },
    {
      title: 'Her şey geri alınır',
      text: 'Hesap, kayıt, günlük, maaş ve mesai değişikliğinden sonra çıkan bildirimde “Geri al” var.',
    },
    {
      title: 'Telefonda Menü',
      text: 'Alt çubuğun sağındaki Menü bütün ekranları açar.',
    },
    {
      title: 'Ödemeyi ertele',
      text: 'Bu ay ödemeyeceksen “Ertele”ye bas: gününü seç, bankanın istediği faizi yaz. Borçlarım’da ve bekleyen her ödemede var.',
      examples: ['Kart 10.000 + faiz 900 → gelecek ay 10.900'],
    },
    {
      title: 'Tutarlar yazarken ayrılıyor',
      text: 'Her para kutusunda binlikler kendiliğinden ayrılır; nokta koymana gerek yok.',
      examples: ['150000 → 150.000'],
    },
    {
      title: 'Avans, maaştan düşüyor',
      text: 'Beklenen maaşın tamamını yaz. Aldığın avanslar düşülür, kalan görünür.',
      examples: ['Maaş 48.000, avans 18.000 → gelecek 30.000'],
    },
    {
      title: 'Yeni gelir kalemleri',
      text: 'Avans, Mesai ücreti, Prim / ikramiye, Satış, İade ve Hediye geldi. Olmayanı “Kalem ekle” ile kendin ekle.',
    },
    {
      title: 'Borç aldım, Alacağım geldi',
      text: 'Gelir sayılmaz. Kişiyi seçersin; borç Borçlarım’a yazılır ya da oradan düşer.',
    },
    {
      title: 'Borcu eksi yazmak yok',
      text: 'Kart, kredi ve kişi borcunu düz sayı yaz; eksiyi program koyar.',
    },
    {
      title: 'Soru işareti artık her ekranda',
      text: 'O ekranda yapabildiğin her şeyi örnekleriyle listeler.',
    },
  ],
  screens: {
    today: [
      {
        title: 'Bugün ne kadar harcayabilirim?',
        text: 'Bankandaki ve cebindeki paradan, maaşa kadar bekleyen ödemeler düşülür; kalan günlere bölünür.',
      },
      {
        title: 'Tek satırla kaydet',
        text: 'Üstteki satıra yaz, Enter’a bas. Sıra önemli değil; tutarı, yeri, hesabı ve günü program anlar.',
        examples: ['market 350', 'kk benzin 1.200 dün', 'avans 5000'],
      },
      {
        title: 'Yazmadan, seçerek kaydet',
        text: 'Satıra tıkla, altında beş parça çıkar: gider ya da gelir, tutar, neresi, ödeme şekli, gün.',
      },
      {
        title: 'İleri tarihli yaz',
        text: 'Günü gelmemiş kayıt plan olur: bakiyene girmez, Yaklaşanlar’da ve 30 günlük eğride görünür.',
        examples: ['yarın kira 14.000', 'haftaya fatura 800', 'ay sonu aidat 600'],
      },
      {
        title: 'Ödenince tike bas',
        text: 'Yaklaşanlar’daki tik “oldu” demektir. Kaydı tutup Son hareketler’e bırakmak da aynı işi yapar.',
      },
      {
        title: 'Önündeki 30 gün',
        text: 'Eğride bir günün üstüne gel: o günkü paranı ve ödemelerini gör. Kaydı tutup bir güne bırakırsan tarihi o gün olur.',
      },
      {
        title: 'Ödeme şeklini değiştir',
        text: 'Bir kaydı tutunca altta hesapların dizilir. Birine bırak, o hesaptan ödenmiş olur.',
      },
      {
        title: 'Maaş ve avans',
        text: 'Beklenen maaşın tamamını yaz; avans aldıkça kalan kendiliğinden azalır.',
        examples: ['28 ocak maaş 48.000', 'avans 5000'],
      },
    ],
    transactions: [
      {
        title: 'Oldu ve Olacak',
        text: 'Solda gerçekleşenler, sağda bekleyenler. Bekleyeni tikle ya da tutup Oldu’ya bırak; tersi de olur.',
      },
      {
        title: 'Bir güne bak',
        text: 'Gün şeridinde güne tıkla, yalnız o gün kalsın. Bir daha tıkla, bütün ay geri gelsin.',
      },
      {
        title: 'Tarihi sürükleyerek değiştir',
        text: 'Kaydı tut, gün şeridinde istediğin güne bırak.',
      },
      {
        title: 'Ara ve süz',
        text: 'Arama nota, kaleme ve hesap adına bakar. Yanındaki kutu yalnız gideri, geliri, transferi ya da tek hesabı gösterir.',
      },
      {
        title: 'Başka aya geç',
        text: 'Okları kullan ya da ayın adına tıklayıp seç. Takvim simgesi büyük takvimi açar.',
      },
      {
        title: 'Kaydı düzelt ya da sil',
        text: 'Kayda tıkla: tutar, tarih, kalem, hesap, not değişir.',
      },
      {
        title: 'Her ay tekrarlansın',
        text: 'Ekle’de “Tekrar” kutusundan haftalık, aylık ya da yıllık seç, kaç kez olduğunu yaz.',
        examples: ['Kira 14.000 · her ay · 12 kez'],
      },
      {
        title: 'Taksitle böl',
        text: 'Aynı kutuda “Taksitle böl”: tutar taksitlere ayrılır, her biri kendi ayına yazılır.',
        examples: ['Telefon 12.000 · 6 taksit → ayda 2.000'],
      },
      {
        title: 'Sonrakilere de uygula',
        text: 'Tekrar eden bir kaydı açınca değişikliği ya da silmeyi sonraki aylara da uygulayabilirsin.',
      },
      {
        title: 'Bir kısmı oldu',
        text: 'Planlı kaydı aç, gelen ya da ödenen kısmı yaz. Kalanı planlı kalır.',
        examples: ['20.000 maaşın 8.000’i geldi → 12.000 bekliyor'],
      },
      {
        title: 'Kendi kalemini ekle',
        text: 'Kalemlerin sonundaki “Kalem ekle” ile yeni gider ya da gelir kalemi aç. Ayarlar’dan kaldırırsın.',
        examples: ['Burs', 'Halı saha'],
      },
      {
        title: 'Borç aldım, Alacağım geldi',
        text: 'Gelir kalemleri arasındadır ama gelir sayılmaz: kişiyi seçersin, borç Borçlarım’da takip edilir.',
      },
    ],
    wallet: [
      {
        title: 'Hesap ekle',
        text: 'Nakit, banka ve birikim burada durur. Bugün içinde ne varsa onu yaz.',
        examples: ['Maaş hesabı · Banka · 12.500'],
      },
      {
        title: 'Hesaplar arası para aktar',
        text: 'Bir hesabı tut, ötekinin üstüne bırak; aktarma penceresi hazır açılır.',
      },
      {
        title: 'Sırasını değiştir',
        text: 'Soldaki noktalardan tutup taşı. Üstteki hesap, hızlı kayıtta ilk seçilendir.',
      },
      {
        title: 'Birikim ayrı durur',
        text: 'Birikim hesabındaki para “bugün harcayabileceğin” tutara katılmaz.',
      },
      {
        title: 'Arşive kaldır',
        text: 'Kullanmadığın hesabı açıp arşive kaldır: kayıtları durur, hesap listelerden çıkar.',
      },
    ],
    debts: [
      {
        title: 'Ödemeyi ertele',
        text: '“Ertele”: gelecek aya ya da seçtiğin güne. Faizi lira olarak yaz; ödemeye eklenir, raporda gider sayılır. Taksitte yalnız sıradaki taksit kayar.',
        examples: ['Kart 10.000 + faiz 900 → gelecek ay 10.900'],
      },
      {
        title: 'Kart borcu',
        text: 'Borcu düz sayı yaz, eksiyi program koyar. Son ödeme gününü yazarsan o gün bankandan düşeceği tahmine girer.',
        examples: ['Kart · 18.750 · ayın 15’i'],
      },
      {
        title: 'Kredi',
        text: 'Türünü “Kredi / borç” seç, aylık taksiti ve kalan sayıyı yaz. Kalan borcu ve ödeme planını program kurar.',
        examples: ['Taksit 4.250 · 18 ay → borç 76.500'],
      },
      {
        title: 'Taksitleri düzelt',
        text: 'Borca tıkla; taksit tutarını, kalan sayıyı, tarihi ya da ödeme hesabını değiştir. Ödenmişlere dokunulmaz.',
      },
      {
        title: 'Kart ya da kişi borcu taksitle',
        text: 'Borcu açıp “Taksitle ödeniyor”u aç, kaç taksit olduğunu yaz. Aylık tutarı boş bırakırsan borç eşit bölünür. Kartta taksit dışında kalan, son ödeme gününde ödenir.',
        examples: ['Kart 6.000 · 6 taksit → ayda 1.000', 'Bana borçlu 3.000 · 3 taksit'],
      },
      {
        title: 'Kişiyle borç',
        text: 'Türünü “Kişi” seç, kimin borçlu olduğunu işaretle: Ben borçluyum ya da Bana borçlu.',
      },
      {
        title: 'Öde, Tahsil et',
        text: 'Satırdaki düğme sıradaki ödemeyi hazır açar; kaydedince o taksit ödenmiş olur. Satırda sıradaki ödemenin günü ve kalan taksit sayısı yazar.',
      },
    ],
    salary: [
      {
        title: 'Maaşını bir kez tanıt',
        text: 'Aylık, günlük ya da saatlik; maaş günü, günlük saat ve mesainin kaç katı ödendiği.',
        examples: ['Aylık 48.000 · ayın 28’i · 7,5 saat · mesai 1,5 kat'],
      },
      {
        title: 'Hak edilen',
        text: 'Mesai ve İzin’de işaretlediğin günlerden hesaplanır: mesai eklenir, ücretsiz izin düşülür.',
      },
      {
        title: 'Alınan ve kalan',
        text: 'Maaş, avans ve mesai ücreti olarak yazdıkların toplanır; kalan alacağın yanında durur.',
      },
      {
        title: 'Avans nasıl düşer?',
        text: 'Son maaştan sonra aldığın avanslar, beklenen ilk maaştan düşülür. Maaştan büyükse artanı sonrakine geçer.',
        examples: ['avans 5000', 'Maaş 48.000 → gelecek 43.000'],
      },
      {
        title: 'Geçmiş aylar',
        text: 'Üstteki oklarla ya da ayın adına tıklayıp seçerek başka ayın hesabına bak.',
      },
    ],
    work: [
      {
        title: 'Günü işaretle',
        text: 'Güne tıkla: çalıştım, yıllık izin, raporlu, ücretsiz izin, resmî tatil.',
      },
      {
        title: 'Saat ve mesai yaz',
        text: 'Çalıştığın saati ve mesaiyi ayrı yaz; istersen not düş.',
        examples: ['8 saat, 3 saat mesai · “Sevkiyat yetişti”'],
      },
      {
        title: 'Toplu doldur',
        text: 'Tek düğme, ayın bugüne kadarki boş hafta içi günlerini “çalıştım” yapar.',
      },
      {
        title: 'Maaşım’a bağlı',
        text: 'Burada yazdığın her gün, Maaşım’daki hak edilen tutarı değiştirir.',
      },
    ],
    budget: [
      {
        title: 'Zarf nedir?',
        text: 'Bir kaleme ayırdığın aylık sınırdır. Harcadıkça azalır; sorunlu olan en üstte durur.',
        examples: ['Market · ayda 8.000'],
      },
      {
        title: 'Hazır bütçe',
        text: '“Son 3 aya göre kur” harcamalarına bakıp zarfları açar; sonra istediğin gibi değiştirirsin.',
      },
      {
        title: 'Zarftan zarfa aktar',
        text: 'Artan zarfı tut, ötekinin üstüne bırak. İki zarfın sınırı buna göre değişir.',
      },
      {
        title: 'Hedef koy',
        text: 'Tutarı ve istersen son tarihi yaz; ayda ne kadar ayırman gerektiğini gösterir.',
        examples: ['Tatil · 40.000 · Temmuz'],
      },
      {
        title: 'Hedefe her ay kendiliğinden ayır',
        text: 'Hedefte “Her ay otomatik ayır”ı aç: ödemeler planlanır, Yaklaşanlar’da görünür.',
      },
      {
        title: 'Artan parayı hedefe gönder',
        text: 'Zarfı tutup hedefin üstüne bırak: para birikime geçer.',
      },
      {
        title: 'Gelirin nereye gidiyor?',
        text: 'Üstteki satırın sağındaki düğme gelirin zarflara, kredi ve birikime nasıl dağıldığını açar.',
      },
    ],
    reports: [
      { title: 'Ay ya da yıl', text: 'Üstten seç, oklarla geriye git.' },
      {
        title: 'İstediğin tarih aralığı',
        text: 'Dönemin adına tıkla: hazır aralıklar ya da başlangıç ve bitiş günü.',
        examples: ['Son 90 gün', '1 Eylül – 15 Ekim'],
      },
      {
        title: 'Karşılaştırma',
        text: 'Giren, çıkan ve kalanın altında önceki dönemin aynı günlerine göre fark yazar.',
      },
      {
        title: 'Gün gün harcama',
        text: 'Çubuğun üstüne gel, o günün tutarını gör. Yıl seçiliyken aylar görünür.',
      },
      {
        title: 'Para nereye gitti?',
        text: 'Kalemler büyükten küçüğe sıralanır; kredi taksitleri ayrı yazılır.',
      },
      {
        title: 'Neler sayılmaz?',
        text: 'Hesaplar arası aktarma, aldığın borç ve geri gelen alacak, gelir ya da gider değildir.',
      },
    ],
    journal: [
      {
        title: 'Günlük',
        text: 'O gün ne olduysa yaz, istersen etiket seç. Tarihi değiştirip geçmiş günlere de yazabilirsin; üstteki etiketlerle süzersin.',
        examples: ['Yeni işin ilk günü · İş'],
      },
      {
        title: 'Planlarım',
        text: 'Hedefini ve tarihini yaz; tarihi en yakın olan üstte durur. Okuna basınca adımları, tarihi ve bağlı birikimi açarsın.',
        examples: ['Ehliyet al · Mart · 2/4 adım'],
      },
      {
        title: 'Birikim bağla',
        text: 'Bütçem’de bir birikim hedefin varsa plana bağla; ne kadar biriktiğin planın altında görünür.',
      },
      {
        title: 'Hafta',
        text: 'Bir haftanın notları ve o hafta tarihi gelen hedefler, gün gün. Oklarla önceki ve sonraki haftaya geçersin.',
      },
      {
        title: 'Hatırlatma',
        text: 'Tarihine 14 gün kalan ya da tarihi geçen hedef Bugün ekranında çıkar.',
      },
      { title: 'Yapıldı', text: 'Planın başındaki kutuya bas; Yapıldı bölümüne iner.' },
    ],
    settings: [
      { title: 'Dil ve tema', text: 'Türkçe ya da İngilizce; açık, koyu ya da cihazınki gibi.' },
      {
        title: 'Kendi kalemlerin',
        text: 'Eklediğin gider ve gelir kalemleri burada listelenir, buradan kaldırılır. Eski kayıtların adı durur.',
      },
      {
        title: 'Yedek al, geri yükle',
        text: 'Yedek defterin tamamıdır: hesaplar, hareketler, bütçe, maaş, mesai ve günlük. Dosyayı ekrana bırakınca geri yüklenir.',
      },
      { title: 'Şifreni değiştir', text: 'Yeni şifre bütün cihazlarında geçerli olur.' },
      {
        title: 'Tanıtımı yeniden göster',
        text: 'Ekranlardaki adım adım tanıtım baştan başlar.',
      },
    ],
    everywhere: [
      {
        title: 'Komutlar: Ctrl K',
        text: 'Her ekrana git, yeni kayıt aç, tutarları gizle. Kayıt yazıp Enter’a basarsan oradan da kaydeder.',
        examples: ['Ctrl K › kahve 85'],
      },
      { title: 'Eğik çizgi tuşu: /', text: 'Nerede olursan ol, hızlı kayıt satırını açar.' },
      {
        title: 'Tutarı kısa yaz',
        text: 'Bin ve milyon için kısaltma kullanabilirsin.',
        examples: ['3k → 3.000', '2,5 bin → 2.500', '1,5 milyon → 1.500.000'],
      },
      {
        title: 'Tutarları gizle',
        text: 'Göz simgesi bütün tutarları bulanıklaştırır; ekranı birine gösterirken kullan.',
      },
      {
        title: 'Geri al',
        text: 'Kayıt, hesap, günlük, maaş ve mesai değişikliğinden; silme ve sürüklemeden sonra çıkan bildirimde Geri al vardır.',
      },
      {
        title: 'Telefonda',
        text: 'Ortadaki + kayıt açar. Sağdaki Menü bütün ekranları ve çıkışı gösterir.',
      },
      {
        title: 'Bütün cihazlarında aynı',
        text: 'Aynı hesapla girince defterin gelir. İnternet yokken yazdıkların bekler, bağlanınca gönderilir.',
      },
    ],
  },
};

export default tr;
