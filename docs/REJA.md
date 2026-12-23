# Temur Shatranji: hozirgi holat va reja

Sana: 2026-12-23

## 1. Hozirgi holat

| Qism | Holati |
|---|---|
| O'yin qoidalari | Manbalar bilan solishtirildi (2026-12-23), 3 ta xato tuzatildi. Farqlar: `docs/RULES.md`, 6-bo'lim |
| Botga qarshi | Ishlaydi: 3 daraja, internetsiz ham o'ynaladi |
| Bitta ekranda ikki kishi | Ishlaydi |
| Do'st bilan / tasodifiy raqib | Lokal ishlaydi: soat, durang, taslim, reyting, o'yinga qaytish, "Yana o'ynash" |
| GitHub'dagi sinov havolasi | Serversiz: faqat botga qarshi va bitta ekranda |
| Telegram ichida | Sinalmagan: haqiqiy HTTPS manzil kerak |
| Marketing va PR | Tizim yo'q. Tayyor asoslar: taklif havolasi, reyting jadvali, bot |

Lokal ishga tushirish: `npm run dev`, keyin http://localhost:5173

## 2. Tizimdagi kamchiliklar

### Ommaga chiqishdan oldin shart

1. ✅ So'rov cheklovi endi har bir IP manzilga alohida hisoblanadi.
2. ✅ Tashqariga faqat HTTPS (Caddy) ochiq, server porti yopildi.
3. ✅ Telegram ID boshqa o'yinchilarga ko'rinmaydi.
4. ✅ Baza har kuni nusxalanadi, oxirgi 14 kun saqlanadi.
5. ✅ Git tarixi boshlandi.
6. ⬜ Server va domen, Telegram'da ikki telefonda sinov: [ISHGA-TUSHIRISH.md](ISHGA-TUSHIRISH.md)

### Keyingi navbatda

7. ✅ Amal bajarilmasa yoki aloqa bo'lmasa, o'yinchi xabar ko'radi.
8. ✅ Onlayn o'yinda olingan donalar ko'rinadi.
9. ✅ Onlayn o'yindan chiqqan o'yinchiga "O'yinga qaytish" tugmasi chiqadi.
10. ✅ Tugagan o'yinlar server xotirasidan o'chiriladi.
11. ✅ Bitta juftlikning kuniga faqat 3 ta o'yini reytingga hisoblanadi.
12. ✅ Server qayta ishga tushsa, takrorlanish hisobi va olingan donalar tiklanadi.

## 3. Marketing va PR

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

## 4. Bosqichlar

| Bosqich | Ishlar | Tayyor bo'lish belgisi |
|---|---|---|
| 1. Ishga tushirish | 2-bo'limdagi 1–6: server va domen; Telegram'da sinov | Ikki telefon Telegram'da o'yinni oxirigacha o'ynadi |
| 2. Sinov guruhi | 7–9; o'rgatuvchi dars; o'lchov | 20–30 kishi o'ynadi, yarmidan ko'pi birinchi o'yinni tugatdi |
| 3. Tarqalish | Natija kartasi, "Yana o'ynash", kunlik masala, xabarnoma | O'yinchilar do'st olib kela boshladi |
| 4. PR | Videolar, kanal hamkorligi, turnir, 9-aprel | Oqim kelganda server bardosh berdi |
| 5. Kengayish | Ingliz va rus tili, kuchliroq bot, o'yin tahlili | Chet eldan doimiy o'yinchilar |

Reklamani 2-bosqichdan oldin boshlamaslik kerak: odamlar kelib qoidani tushunmasa, qaytmaydi.
