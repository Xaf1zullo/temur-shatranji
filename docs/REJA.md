# Temur Shatranji: mukammallash rejasi

Yangilandi: 2026-12-24

**Maqsad:** shaxmatni biladigan, lekin Temur shatranjini birinchi marta ko'rgan odam telefonda yordamsiz o'ynab, birinchi o'yinni oxirigacha yetkazsin va yana qaytsin.

**Tartib:** avval o'yinning o'zi, keyin tarqatish, server eng oxirida.

## 1. Hozirgi holat

| Qism | Holati |
|---|---|
| Qoidalar | Ochiq manbalar bilan solishtirilgan; mutaxassis hali ko'rmagan ([RULES.md](RULES.md), 6-bo'lim) |
| Botga qarshi, bitta ekranda ikki kishi | Ishlaydi |
| Onlayn, do'st bilan, reyting | Lokal ishlaydi, server kerak |
| Sinov havolasi | https://xaf1zullo.github.io/temur-shatranji/ (serversiz) |
| Telegram ichida, haqiqiy telefonlarda | Sinalmagan |

## 2. Topilgan zaif joylar

2026-12-24 da o'lchandi: bot darajalari o'zaro 6 ta o'yin o'ynadi, sahifa 360×640 va 740×360 ekranda ochildi.

| Nima | Dalil |
|---|---|
| ✅ "Qiyin" bot "O'rta"dan deyarli kuchli emas | 4 o'yindan 1 tasida yutdi, 1 tasi durang, 2 tasi 160 yurishda ham tugamadi |
| ✅ "Qiyin" bot yurishlarning ko'pini ko'rmaydi | Vaqti tugaguncha mumkin bo'lgan yurishlarning o'rtacha 8–32 foizini ko'rib ulguradi |
| ✅ Bot takrorlanishni bilmaydi | Unga faqat hozirgi holat beriladi, shuning uchun yutib turib durangga tushishi mumkin |
| ✅ O'yin yo'qoladi | Sahifa yangilansa yoki orqaga tugmasi bosilsa, bot bilan o'yin ogohlantirishsiz o'chadi |
| ✅ Telefon yonboshlasa, taxta sig'maydi | 740×360 da taxtaning faqat yuqori yarmi ko'rinadi |
| Kataklar mayda | 360 px ekranda katak 28,6 px, qulay bosish uchun odatda 44 px tavsiya qilinadi |
| ✅ Donani sudrab bo'lmaydi | Faqat ikki marta bosib yuriladi |
| ✅ Yangi odamga dars yo'q | 13 xil donani faqat matndan o'rganadi |
| Havola chiroyli ko'rinmaydi | Belgi, ulashish rasmi va telefonga o'rnatish yo'q |
| Ko'zi ojizlar uchun taxta yopiq | Ekran o'quvchi faqat "f3" deydi, qaysi dona turganini aytmaydi |

## 3. Bosqichlar

Har bosqich oxirida havola yangilanadi, siz sinaysiz, izohlaringiz keyingi bosqichdan oldin tuzatiladi.

### 1-bosqich. Sinovga xalaqit beradigan narsalar

- [x] Boshlangan o'yin saqlanadi, qaytganda "Davom ettirish" chiqadi
- [x] Tugamagan o'yin ustidan yangisini boshlashdan oldin so'raladi
- [x] Telefon yonboshlaganda taxta to'liq sig'adi
- [x] Donani barmoq bilan sudrash; sudralganda dona kattalashib, barmoq ustida ko'rinadi
- [x] Botga qarshi o'yinda taslim bo'lish

Bajarildi: 2026-12-24. Haqiqiy telefonda sinash qoldi.

**Tayyor belgisi:** 360 px telefonda 20 ta yurishda birorta ham noto'g'ri katak bosilmaydi; sahifa yangilansa ham o'yin joyida turadi.

### 2-bosqich. Haqiqiy raqib bo'ladigan bot

- [x] Vaqti yetguncha bosqichma-bosqich chuqurlashib o'ylaydi, hech bir yurish tashlab ketilmaydi
- [x] Dona almashinuvini oxirigacha hisoblaydi, bekorga dona bermaydi
- [x] Takrorlanish va qal'a orqali durangni hisobga oladi
- [x] O'ylash tezligi oshiriladi
- [x] Darajalar qayta sozlanadi: "Oson" yangi odam yuta oladigan bo'ladi

**Tayyor belgisi:** har bir daraja o'zidan pastdagi bilan 20 o'yindan kamida 15 tasini yutadi; yurish oddiy telefonda 3 soniyadan oshmaydi.

Bajarildi: 2026-12-24. O'lchov natijasi:

- "O'rta" "Oson"ni 20 o'yindan 20 tasida, "Qiyin" "O'rta"ni 20 tadan 20 tasida yutdi. "Qiyin"ga yurishga atigi 0,3 soniya berilgan edi, ilovada u 2 soniyagacha o'ylaydi.
- Yangi "Qiyin" eski "Qiyin"ni 8 o'yindan 8 tasida yutdi.
- Kompyuter brauzerida "Qiyin" 1,4–2,1 soniyada yurdi. O'ylash vaqti soat bo'yicha cheklangan, haqiqiy telefonda o'lchash qoldi.
- "Oson" yurishlarining yarmini tasodifiy qiladigan raqibni 20 o'yinda bir marta ham yuta olmadi (18 durang yoki tugamagan, 2 mag'lubiyat). Haqiqiy yangi o'yinchi bilan sinash qoldi.

### 3-bosqich. Yangi o'yinchi tushunadigan bo'lsin

- [x] 2 daqiqalik dars: har bir yangi dona bitta kichik mashq bilan. Avval jirafa, tuya, fil
- [x] Dona tanlansa, qanday yurishi taxta ostida chiqadi (sozlamalarda o'chirsa bo'ladi)
- [x] "Maslahat" tugmasi: bitta yaxshi yurishni ko'rsatadi
- [x] G'alati holatlar o'sha paytda tushuntiriladi: qal'a, shohni almashtirish, piyodalar piyodasi
- [x] O'yin tugaganda sababi oddiy gap bilan aytiladi

Bajarildi: 2026-12-24. Tirik odamlar bilan sinash qoldi.

**Tayyor belgisi:** qoidani bilmaydigan 5 kishidan 4 tasi yordamsiz birinchi o'yinni tugatadi.

### 4-bosqich. O'yindan keyin

- [x] Tugagan o'yinni yurishma-yurish qayta ko'rish
- [x] Eng katta xatoni va o'rniga yaxshiroq yurishni ko'rsatish
- [x] Botga qarshi natijalar: har darajada nechta g'alaba
- [x] Natija kartasi: yuborishga tayyor rasm
- [x] Kunlik masala

Bajarildi: 2026-12-24. Tirik odamlar bilan sinash qoldi.

- 171 ta masala tayyor (57 tasi bir yurishli, 114 tasi ikki yurishli), har birining yechimi yagona ekani dastur bilan isbotlangan. Tugagach boshidan aylanadi. Yangisini `web/scripts/make-puzzles.ts` yasaydi.
- 60 yurishli o'yin tahlili kompyuter brauzerida 7,7 soniya oldi, telefonda o'lchash qoldi.

**Tayyor belgisi:** sinovchilarning yarmi ertasi kuni o'zi qaytib kiradi.

### 5-bosqich. Sayqal

- [ ] Belgi, ulashish rasmi, telefon ekraniga o'rnatish, internetsiz ochilish
- [ ] Rus va ingliz tili
- [ ] Ekran o'quvchi donani va katakni aytadi, klaviaturada o'ynash mumkin
- [ ] Taxta rangini tanlash
- [ ] Qoidalarni shaxmat tarixi mutaxassisi ko'rib chiqadi
- [ ] Android va iPhone'da haqiqiy sinov

**Tayyor belgisi:** uch xil telefonda bitta ham xatosiz to'liq o'yin; qoidalar bo'yicha ochiq savol qolmaydi.

## 4. Server (egasi aytganda)

Onlayn o'yin, reyting va Telegram uchun kerak. Xavfsizlik, zaxira nusxa va onlayn o'yin kamchiliklari bo'yicha ishlar bajarilgan. Qolgani: server va domen, Telegram'da ikki telefonda sinov: [ISHGA-TUSHIRISH.md](ISHGA-TUSHIRISH.md).

## 5. Marketing va PR (o'yin mukammal bo'lgandan keyin)

**Asosiy fikr:** "Amir Temur o'ynagan shaxmatni telefoningizda o'ynang." Jirafa, tuya va fil bor shaxmat o'zi yangilik, uni tushuntirish shart emas.

**Kimga:** shaxmat ishqibozlari; maktab va shaxmat to'garaklari; tarix va milliy meros auditoriyasi; chet eldagi shaxmat variantlari jamoasi (ingliz tili kerak).

### Mahsulot ichida (o'zi tarqalishi uchun)

| Nima | Nega |
|---|---|
| Natija kartasi: rasm va "Meni yengib ko'r" havolasi | Har bir o'yin reklamaga aylanadi |
| O'yindan keyin "Yana o'ynash" | O'yinchi ketib qolmaydi |
| 2 daqiqalik o'rgatuvchi dars | 13 xil dona yangi odamni cho'chitadi |
| Kunlik masala ("2 yurishda mot") | Har kuni qaytishga sabab |
| "Sizning navbatingiz" bot xabari | O'yinchini qaytaradi; faqat rozilik bilan |
| Haftalik turnir | Kontent va raqobat |

### Tashqarida

- **Reels va Shorts:** har bir dona haqida 15–20 soniyalik video. Jirafadan boshlash kerak, eng g'alati yuradigani shu.
- **Telegram:** o'z kanalingiz, keyin shaxmat va tarix kanallari bilan hamkorlik.
- **Matbuot:** voqea "Temuriylar shaxmati qaytdi". Eng qulay kun: 9-aprel, Amir Temur tavalludi.
- **Hamkorlar:** maktab to'garaklari, Shaxmat federatsiyasi, Temuriylar tarixi davlat muzeyi.

Matbuotga chiqishdan oldin tarixiy da'volarni mutaxassisga tekshirtirish kerak. Manbalar `docs/RULES.md` da.

### Nimani o'lchash

Hozir hech narsa o'lchanmaydi, shuning uchun reklama foyda berganini bilib bo'lmaydi. Eng kerakli 4 raqam:

1. Botni ochganlarning necha foizi birinchi o'yinni boshladi
2. Birinchi o'yinni necha foizi tugatdi
3. Ertasi kuni va 7 kundan keyin necha foizi qaytdi
4. Bir o'yinchi o'rtacha nechta do'stini olib keldi

## 6. Hozircha qilinmaydi

Turnirlar, chat, pullik imkoniyatlar, 3D taxta va alohida ilova. Ular asosiy o'yinni yaxshilamaydi, 5-bosqichdan keyin qayta ko'riladi.
