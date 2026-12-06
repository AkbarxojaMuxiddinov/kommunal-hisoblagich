<div align="center">

# 🔥 Kommunal Hisoblagich

**Gaz va svet ko'rsatkichlarini yozib borish, oylik sarf va to'lovni grafikda ko'rish.**

![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy%202-D71F00?logo=sqlalchemy&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini%20AI-8E75B2?logo=googlegemini&logoColor=white)

**[🌐 Jonli demo](https://kommunal-hisoblagich.vercel.app)**

<img src="docs/mobile.jpg" alt="Telefondagi ko'rinish" width="300">

</div>

---

Har oy hisoblagichdagi sonni kiritasiz — ilova oldingi ko'rsatkichdan qancha sarflanganini, oylar kesimida grafikni va tarif bo'yicha qancha to'lash kerakligini o'zi hisoblaydi. Hisoblagichni suratga olsangiz, sonni AI o'qib beradi.

## ✨ Imkoniyatlar

- **Ko'rsatkichlar:** gaz (m³) va svet (kVt·soat) uchun alohida yozuvlar, sarf har safar oldingi ko'rsatkichdan hisoblanadi.
- **Tekshiruvlar:** ko'rsatkich oldingisidan kichik yoki keyingisidan katta bo'la olmaydi, bir kunga ikki marta yozib bo'lmaydi, kelajak sana qabul qilinmaydi.
- **Oylik statistika:** so'nggi 1–60 oy bo'yicha sarf, o'rtacha chiziq va tarif asosida to'lov summasi.
- **Prognoz:** so'nggi 3 oyga qarab keyingi oy sarfi va to'lovi taxmin qilinadi.
- **Ortiqcha sarf ogohlantirishi:** oxirgi oy oldingi oylar o'rtachasidan 30% va undan ko'p bo'lsa, ogohlantirish chiqadi.
- **Tahrirlash:** xato kiritilgan ko'rsatkichni o'chirmasdan tuzatish, barcha tekshiruvlar qayta ishlaydi.
- **Tariflar:** har bir foydalanuvchi o'z narxini kiritadi va o'zgartiradi.
- **AI bilan o'qish:** hisoblagich surati Gemini'ga yuboriladi, o'qilgan son formaga tushadi va foydalanuvchi tasdiqlagach saqlanadi.
- **Xavfsizlik:** JWT autentifikatsiya, bcrypt parollar, har kim faqat o'z ma'lumotini ko'radi.
- **Mobil interfeys:** telefonda kamera orqali to'g'ridan-to'g'ri suratga olish.

## 🏗 Arxitektura

```mermaid
flowchart LR
    U[Brauzer / telefon] --> F[HTML · CSS · JS]
    F --> A[FastAPI]
    A --> P[(PostgreSQL)]
    A --> G[Gemini API]
```

FastAPI ham API'ni, ham frontend fayllarini bitta konteynerdan beradi. Sarf bazada saqlanmaydi — har so'rovda ko'rsatkichlar ketma-ketligidan hisoblanadi, shuning uchun eski yozuvni o'chirish yoki qo'shish natijani buzmaydi.

## 🚀 O'rnatish

### 1. Muhit faylini sozlash

```powershell
Copy-Item backend\.env.example backend\.env
```

| O'zgaruvchi | Qiymat |
|---|---|
| `SECRET_KEY` | Uzun, tasodifiy maxfiy kalit (JWT uchun) |
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/apikey) dan olingan bepul kalit. Bo'sh qolsa, rasmdan o'qish o'chiq turadi |

`.env` ni hech qachon repozitoriyga qo'shmang.

### 2. Docker bilan ishga tushirish

```powershell
docker compose up --build -d
```

- Sayt: <http://localhost:8000>
- Swagger: <http://localhost:8000/docs>
- Health check: <http://localhost:8000/api/health>

### Docker'siz (SQLite bilan)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\uvicorn app.main:app --reload
```

### Deploy

Loyiha Vercel'da ishlaydi: `index.py` FastAPI ilovasini serverless funksiya sifatida ochadi, frontend o'sha ilovadan beriladi. Demo SQLite'ni vaqtinchalik xotirada ishlatadi, shuning uchun ma'lumotlar vaqti-vaqti bilan tozalanadi; doimiy saqlash uchun `DATABASE_URL` ga PostgreSQL manzilini bering.

## 🔌 API

Himoyalangan endpointlar `Authorization: Bearer <token>` talab qiladi.

| Endpoint | Vazifasi |
|---|---|
| `POST /api/auth/register` | Ro'yxatdan o'tish |
| `POST /api/auth/login` | Token olish |
| `GET /api/auth/me` | Joriy foydalanuvchi |
| `GET /api/tariffs` | Tariflar ro'yxati |
| `PUT /api/tariffs/{type}` | Tarifni kiritish yoki yangilash |
| `GET /api/readings?type=` | Ko'rsatkichlar va har biridagi sarf |
| `POST /api/readings` | Yangi ko'rsatkich |
| `PUT /api/readings/{id}` | Ko'rsatkichni tahrirlash |
| `DELETE /api/readings/{id}` | Ko'rsatkichni o'chirish |
| `POST /api/readings/scan` | Hisoblagich suratidan sonni o'qish |
| `GET /api/stats/monthly?type=&months=` | Oylik sarf va to'lov |
| `GET /api/stats/forecast?type=` | Keyingi oy prognozi va ortiqcha sarf ogohlantirishi |

## ✅ Testlar

```powershell
cd backend
.\.venv\Scripts\python -m pytest
```

45 ta test: autentifikatsiya, ko'rsatkich qoidalari, boshqa foydalanuvchi ma'lumotiga kirish taqiqi, oylik hisob va AI endpointi (AI o'rniga soxta javob ishlatiladi, internet kerak emas).

## Asosiy jadvallar

- `users` — login va parol xeshi.
- `tariffs` — foydalanuvchi va tur bo'yicha narx.
- `readings` — tur, ko'rsatkich va sana; bir kunga bitta yozuv.

## 🧰 Texnologiyalar

Python 3.12 · FastAPI · SQLAlchemy 2 · Pydantic v2 · PostgreSQL · JWT · bcrypt · Gemini API · pytest · Docker Compose · HTML/CSS/JS
