# TaskFaizm — Pengelola Daftar Tugas Kuliah

Aplikasi web manajemen tugas mahasiswa yang dibangun menggunakan **TypeScript**, **Vite**, dan **CSS modular**. Dilengkapi fitur produktivitas belajar, pemantauan progres visual, serta penyimpanan data lokal dengan dukungan cadangan JSON.

- **Aplikasi online:** https://pengelola-daftar-tugas-kuliah.vercel.app/
- **Halaman tugas (bukti Git dan penjelasan):** https://faizmuhammadilham.my.id/week-06/

## Fitur Utama
- **Manajemen Tugas Lengkap:** Tambah, edit, hapus (dengan fitur *Urungkan / Undo*), dan salin tugas, lengkap dengan template tugas cepat (*Makalah*, *Praktikum*, *Presentasi*, *Resume*) serta pintasan tanggal deadline.
- **Status & Mode Tampilan:** Filter status (*Semua*, *Belum Selesai*, *Selesai*) dengan badge jumlah real-time, pencarian cepat (`/`), filter per mata kuliah, pengurutan, serta mode tampilan **Daftar** dan **Agenda**.
- **Pemantauan Progres & Kalender:** Statistik ringkas, *donut chart* progres kelulusan tugas, pengingat deadline otomatis, dan kalender mini interaktif untuk menyaring tugas berdasarkan tanggal.
- **Produktivitas & Cadangan Data:** Pengatur waktu fokus **Pomodoro 25 menit** serta fitur **Backup & Restore** data tugas dalam format `.json`.
- **Tampilan Responsif & Tema:** Tata letak dashboard sidebar dengan drawer lipat untuk layar ponsel serta dukungan mode **Light / Dark**.

## Menjalankan Proyek
1. `npm install`
2. Salin `.env.example` menjadi `.env`, lalu sesuaikan nilainya
3. `npm run dev` untuk menjalankan server development
4. `npm run build` untuk kompilasi TypeScript dan build produksi (hasil di folder `dist/`)
5. `npm run preview` untuk meninjau hasil build secara lokal

## Environment Variables
| Variabel | Contoh Nilai | Fungsi |
|---|---|---|
| `VITE_APP_NAME` | `TaskFaizm` | Nama aplikasi yang ditampilkan pada antarmuka |
| `VITE_APP_VERSION` | `1.0.0` | Versi rilis aplikasi |

Hanya data non-rahasia yang boleh dimasukkan ke variabel berawalan `VITE_*`, karena nilainya ikut tertanam di hasil build dan dapat dilihat di browser. File `.env` tidak diunggah ke GitHub (dikecualikan melalui `.gitignore`) dan dikonfigurasi langsung pada dashboard **Environment Variables** di Vercel.

## npm
- `dependencies`: paket yang dibutuhkan saat aplikasi berjalan
- `devDependencies`: paket khusus pengembangan (`typescript`, `vite`)
- **Semantic versioning:** format `MAJOR.MINOR.PATCH`. Tanda `^` mengizinkan pembaruan *minor* dan *patch*, namun tidak mengizinkan kenaikan *major*.

## Struktur Proyek
```text
├── public/                 # Aset statis publik
├── src/
│   ├── assets/             # Aset gambar & ikon aplikasi
│   ├── store/              # Penyimpanan generik Store<T> dan integrasi localStorage
│   ├── styles/             # Modular CSS (base, form, controls, components, task, responsive)
│   ├── types/              # Interface, type alias, dan union type
│   ├── ui/                 # Komponen antarmuka (form, daftar tugas, agenda, kalender, modal, toast)
│   ├── utils/              # Utilitas tanggal, kalkulasi statistik, dan fungsi array generik
│   ├── main.ts             # Entry point utama aplikasi & event binding
│   └── style.css           # Aggregator import seluruh modul CSS
├── .env.example            # Template konfigurasi environment variables
├── .gitignore              # Daftar file/folder yang dikecualikan dari Git
├── index.html              # Dokumen HTML utama aplikasi
├── package-lock.json       # Pengunci versi pasti seluruh pohon dependensi npm
├── package.json            # Daftar dependensi dan script npm
├── tsconfig.json           # Konfigurasi compiler TypeScript
└── vite.config.ts          # Konfigurasi bundler & dev server Vite
