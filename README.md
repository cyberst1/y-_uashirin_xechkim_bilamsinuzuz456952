# CyberStudy 🛡️

**CyberStudy** — Chromium (Google Chrome bilan aynan bir xil dvigatel) asosida qurilgan zamonaviy, minimalistik va o'ta chiroyli brauzer. Electron yordamida yaratilgan bo'lib, Chrome'dagi asosiy imkoniyatlarni o'z ichiga oladi.

## ✨ Imkoniyatlar

- 🗂 **Tablar** — bir nechta tab, sudrab ochish/yopish, o'rta tugma bilan yopish, `Ctrl+1..9` bilan tezkor o'tish
- 🔍 **Omnibox (aqlli manzil qatori)** — URL yoki Google qidiruvni avtomatik aniqlaydi, jonli takliflar (tarix + xatcho'p + Google suggest)
- ⬅️➡️ **Navigatsiya** — orqaga, oldinga, yangilash, bosh sahifa
- 🌌 **Yangi tab sahifasi** — animatsiyali fon, soat, salomlashish, sozlanadigan tez havolalar
- ⭐ **Xatcho'plar** — qo'shish/o'chirish, xatcho'plar paneli
- 🕘 **Tarix** — sana bo'yicha guruhlangan, qidiruv bilan
- ⬇️ **Yuklamalar** — jonli holat, pauza/davom ettirish/bekor qilish, papkada ko'rsatish
- 🔎 **Sahifadan qidirish** (`Ctrl+F`)
- 🔍 **Masshtab** (zoom) boshqaruvi
- 🌗 **Mavzular** — tungi / yorug' / tizim
- 🖱 **Kontekst menyu** — havolani yangi tabda ochish, qidirish, tekshirish (inspect) va h.k.
- ⌨️ **Klaviatura yorliqlari** — Chrome'dagidek
- 🪟 **Frameless dizayn** — maxsus oyna boshqaruvi (minimize/maximize/close)

## ⌨️ Klaviatura yorliqlari

| Yorliq | Amal |
|--------|------|
| `Ctrl+T` | Yangi tab |
| `Ctrl+W` | Tabni yopish |
| `Ctrl+Shift+T` | Yopilgan tabni qayta ochish |
| `Ctrl+L` | Manzil qatoriga o'tish |
| `Ctrl+R` / `F5` | Yangilash |
| `Ctrl+D` | Xatcho'p qo'shish/o'chirish |
| `Ctrl+F` | Sahifadan qidirish |
| `Ctrl+J` | Yuklamalar |
| `Ctrl+H` | Tarix |
| `Ctrl + +/-/0` | Masshtab |
| `Ctrl+1..9` | Tabga o'tish |
| `Alt+←/→` | Orqaga / Oldinga |

## 🚀 Ishga tushirish

Kompyuteringizda **Node.js (18+)** o'rnatilgan bo'lishi kerak.

```bash
# Loyiha papkasiga kiring
cd cyberstudy

# Paketlarni o'rnating
npm install

# Brauzerni ishga tushiring
npm start
```

## 📦 Tarqatma (installer) yaratish

```bash
# Joriy platforma uchun
npm run dist
```

Bu Windows uchun `.exe`, macOS uchun `.dmg`, Linux uchun `.AppImage` yaratadi (`release/` papkasida).

## 🏗 Texnologiyalar

- **Electron 31** (Chromium + Node.js)
- Sof **HTML / CSS / JavaScript** (qo'shimcha freymvorklarsiz)
- Xavfsizlik: `contextIsolation`, `nodeIntegration: false`, preload orqali izolyatsiya qilingan IPC

## 📁 Tuzilma

```
cyberstudy/
├── main.js          # Electron main process (oyna, downloads, IPC, kontekst menyu)
├── preload.js       # Xavfsiz IPC ko'prigi (window.cyber API)
├── src/
│   ├── index.html   # Brauzer chrome UI (tablar, toolbar, panellar)
│   ├── styles.css   # Dizayn tizimi (dark/light, glassmorphism, animatsiyalar)
│   ├── renderer.js  # Asosiy mantiq (tablar, navigatsiya, omnibox, tarix, ...)
│   ├── newtab.html  # Yangi tab sahifasi
│   ├── newtab.css
│   └── newtab.js
└── package.json
```

## 📄 Litsenziya

MIT
