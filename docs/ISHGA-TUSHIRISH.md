# Serverga qo'yish va Telegram'ga ulash

## Nima kerak

- **Server (VPS):** Ubuntu 24.04, kamida 2 GB xotira.
- **Domen:** masalan `shatranj.uz`. Subdomen ham bo'ladi.
- **Bot tokeni:** @BotFather'dan. Uni hech kimga yubormang.

## 1. Domenni serverga ulash

Domen sotib olingan joyda DNS bo'limiga `A` yozuvi qo'shing: nomi domeningiz, qiymati serverning IP manzili. Kuchga kirishi bir necha daqiqadan bir necha soatgacha cho'ziladi.

## 2. Serverni tayyorlash

Serverga SSH orqali kiring va Docker o'rnating:

```bash
curl -fsSL https://get.docker.com | sh
```

80 va 443-portlar ochiq bo'lishi kerak.

## 3. Loyihani sozlash

Loyiha papkasini serverga ko'chiring (`node_modules` va `.env` kerak emas). Papka ichida:

```bash
cp .env.example .env
nano .env
```

Ikki qatorni to'ldiring, qolganiga tegmang:

```
BOT_TOKEN=BotFather bergan token
MINI_APP_URL=https://sizning-domeningiz
```

Manzil `https://` bilan boshlansin, oxirida `/` bo'lmasin.

## 4. Ishga tushirish

```bash
docker compose up -d --build
docker compose ps
```

Hamma qatorda `Up` yozilgan bo'lishi kerak. HTTPS sertifikati o'zi olinadi. Brauzerda domeningizni oching: bosh sahifa chiqadi. Onlayn o'yin brauzerda ishlamaydi, bu to'g'ri: unga faqat Telegram orqali kiriladi.

## 5. Telegram'ga ulash

@BotFather'da: `/mybots`, botingiz, **Bot Settings**, **Menu Button**, keyin domeningizni `https://` bilan yuboring.

## 6. Sinov

Ikki telefon va ikki xil Telegram hisobi kerak.

- [ ] Botga `/start` yozilganda tugma chiqadi va o'yin ochiladi
- [ ] Botga qarshi o'yin ishlaydi
- [ ] Do'stga yuborilgan havola botni ochadi, u yerdagi tugma o'yinga olib kiradi
- [ ] Ikkala telefonda yurishlar darhol ko'rinadi
- [ ] Bir telefonda internet o'chirib yoqilsa, o'yin davom etadi
- [ ] O'yin tugagach reyting o'zgaradi, `/rating` uni ko'rsatadi

## Baza zaxirasi

Har kuni `backups/` papkasida nusxa paydo bo'ladi, oxirgi 14 tasi saqlanadi. Server diski buzilsa ular ham yo'qoladi, shuning uchun haftada bir marta o'z kompyuteringizga ko'chirib oling:

```bash
scp -r foydalanuvchi@server-ip:loyiha-papkasi/backups .
```

Nusxadan tiklash (sanani o'zgartiring):

```bash
docker compose stop server
docker compose run --rm server sh -c "rm -f /app/data/temur.db-wal /app/data/temur.db-shm && cp /app/backups/temur-2026-01-31.db /app/data/temur.db"
docker compose start server
```

## Muammo bo'lsa

```bash
docker compose logs --tail 50
```

- **Sayt ochilmayapti:** domen hali serverga ulanmagan yoki 80/443-port yopiq.
- **Bot javob bermayapti:** `BOT_TOKEN` xato.
- **"Server bilan aloqa yo'q":** o'yin Telegram'dan emas, brauzerdan ochilgan yoki token boshqa botniki.
