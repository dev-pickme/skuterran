# SKUTERRAN — E-Scooter Kick Web App

Aplikasi web PWA pelacakan perjalanan e-scooter secara real-time menggunakan GPS, OpenStreetMap + Leaflet, OSRM, Nominatim, dan Supabase.

## Tech Stack
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS
- **Backend & Auth:** Supabase (PostgreSQL, Auth, Storage, Row Level Security)
- **Map & Routing:** OpenStreetMap, Leaflet, OSRM, Nominatim
- **GPS:** Browser Geolocation API (`watchPosition`)

## Setup

### 1. Environment Variables
Salin `.env.example` menjadi `.env.local` dan isi kredensial Supabase Anda:

```bash
cp .env.example .env.local
```

### 2. Database Migration (Supabase)
Jalankan file SQL berikut di **Supabase SQL Editor** (atau melalui Supabase CLI):
- `supabase/migrations/0001_initial_schema.sql`

File ini membuat tabel `profiles`, `trips`, `trip_locations`, `user_settings`, bucket storage `avatars`, trigger auto-profile, serta kebijakan Row Level Security (RLS).

### 3. Install Dependencies & Run
```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.
