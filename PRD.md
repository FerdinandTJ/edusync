Product Requirements Document (PRD)

Product Name: EduSync (Offline-First Academic Grading System)

1. Overview

Target Audience: Asisten Praktikum (Asisten Dosen), Tenaga Pengajar, atau Dosen di lingkungan universitas/sekolah.

The Problem: Menilai tugas atau praktikum (terutama pada sesi live coding dan asistensi tatap muka) di ruangan dengan koneksi internet buruk sering kali menyebabkan delay saat menyimpan nilai. Risiko kehilangan data tinggi jika koneksi putus saat asisten menekan tombol submit nilai.

Value Proposition: Sistem grading yang 100% responsif dan dapat digunakan secara offline. Pengguna dapat melihat data NIM & Nama mahasiswa, memasukkan nilai, serta catatan evaluasi dengan instan tanpa loading, dan sistem akan memastikan semua data tersinkronisasi dengan aman ke cloud secara otomatis saat koneksi internet kembali pulih.

2. Tech Stack & Infrastructure (100% Zero Cost)

Frontend Framework: React (dengan TypeScript) atau Next.js (menggunakan fitur Static Site Generation / SSG untuk PWA).

PWA & Offline Capability: - Service Workers (untuk caching asset UI).

IndexedDB / LocalForage atau RxDB (untuk menyimpan data lokal sementara sebelum sinkronisasi).

Backend & Database (Cloud): Supabase (PostgreSQL).

Memanfaatkan Supabase Auth (Email/Password & Role).

Supabase Realtime (Opsional, untuk notifikasi jika ada pembaruan data dari user lain).

Hosting: Vercel atau Netlify (Gratis untuk frontend, sangat optimal untuk framework React).

Payment Gateway: Tidak diperlukan untuk MVP ini.

3. Features Breakdown

(⭐ Menandakan fitur yang wajib ada di versi Minimum Viable Product / MVP)

A. Core Offline-First Capabilities:

⭐ Local Storage Caching: Semua data kelas, kelompok, dan daftar mahasiswa di-cache saat aplikasi pertama kali dibuka dengan koneksi internet, sehingga tetap bisa diakses penuh saat offline.

⭐ Offline Data Entry: Kemampuan untuk memasukkan nilai dan catatan evaluasi (feedback) meskipun tidak ada koneksi. Data disimpan di IndexedDB.

⭐ Background Sync: Indikator visual (seperti ikon cloud dengan status syncing, offline, atau synced). Saat internet kembali, aplikasi memproses "antrean" data di lokal dan mengunggahnya ke Supabase.

B. User Management & Auth:

⭐ Authentication: Login aman menggunakan Supabase Auth (untuk Asisten Pengajar).

Role Management: Membedakan akses antara Dosen (bisa melihat semua nilai) dan Asisten (hanya bisa menilai kelas/kelompok yang diampu). (Post-MVP)

C. Academic Management:

⭐ Class & Roster View: Menampilkan daftar kelas atau mata praktikum beserta daftar mahasiswanya (NIM dan Nama).

⭐ Group Management (Opsional): Fitur untuk mengelompokkan mahasiswa (contoh: Kelompok 1, Kelompok 2). Fitur kelompok ini bersifat opsional (dapat diaktifkan/dinonaktifkan (toggle) pada pengaturan tiap mata praktikum). Jika aktif, asisten dapat memfilter mahasiswa berdasarkan kelompoknya saat sesi live coding.

⭐ Grading Interface: Form input yang cepat (dioptimalkan untuk navigasi keyboard) untuk memasukkan nilai angka (0-100) dan kotak teks untuk catatan evaluasi (feedback).

Export Data: Fitur untuk mengunduh rekap nilai dalam bentuk CSV/Excel. (Post-MVP)

4. Data Model (Supabase PostgreSQL)

Berikut adalah gambaran relasi tabel utama di database cloud (Supabase). Saat offline, struktur data serupa disimpan dalam database lokal (IndexedDB) namun dengan tambahan kolom penanda status sinkronisasi.

Tabel users (Supabase Auth)

id (UUID, Primary Key)

email (string)

role (enum: 'dosen', 'asisten')

Tabel courses (Mata Kuliah / Praktikum)

id (UUID, Primary Key)

name (string) - Contoh: Praktikum Algoritma & Pemrograman Dasar

code (string) - Contoh: CS101

has_groups (boolean) - Toggle status: true jika praktikum ini menggunakan sistem kelompok.

Tabel groups (Kelompok Praktikum) (Tabel baru)

id (UUID, Primary Key)

course_id (UUID, Foreign Key ke courses.id)

name (string) - Contoh: "Kelompok 1", "Shift Pagi"

Tabel students (Mahasiswa)

id (UUID, Primary Key)

student_number (string) - NIM

name (string) - Nama Mahasiswa

course_id (UUID, Foreign Key ke courses.id)

group_id (UUID, nullable, Foreign Key ke groups.id) - Kosong jika course tidak memakai sistem kelompok.

Tabel grades (Penilaian)

id (UUID, Primary Key)

student_id (UUID, Foreign Key ke students.id)

grader_id (UUID, Foreign Key ke users.id)

assignment_name (string) - Contoh: Live Coding Modul 1

score (integer/decimal)

feedback (text, opsional)

created_at (timestamp)

updated_at (timestamp)

Relasi:

Satu Course memiliki banyak Students dan banyak Groups.

Satu Group memiliki banyak Students.

Satu Student memiliki banyak Grades.

Setiap Grade terkait dengan satu Grader (Asisten yang menilai).

5. Phases of Development (Urutan Pengerjaan)

Phase 1: Foundation & Cloud Setup (Minggu 1)

Inisialisasi project React/Next.js dengan TypeScript dan Tailwind CSS.

Membuat project di Supabase.

Membuat skema database (Tabel courses, groups, students, grades) dan menyiapkan data dummy (seed data).

Menyiapkan fungsi fetch standar untuk membaca data dari Supabase ke frontend.

Phase 2: Offline Architecture & Local Storage (Minggu 2 - Inti Project)

Mengintegrasikan pustaka Local-First (localForage / Dexie.js).

Membangun logika caching: Saat online, simpan daftar courses, groups, dan students ke lokal.

Memodifikasi UI: Ubah aplikasi agar membaca data dari lokal, serta membuat antarmuka tabel mahasiswa yang bisa difilter berdasarkan "Kelompok".

Membuat fungsionalitas UI untuk input grades ke antrean lokal (IndexedDB).

Phase 3: Synchronization Logic (Minggu 3)

Membangun deteksi status online/offline pada aplikasi.

Membuat logika "Background Sync": Fungsi yang memproses antrean grades dari lokal ke Supabase.

Menambahkan indikator UI status sinkronisasi.

Phase 4: Deployment & Polish (Minggu 4)

Mengonfigurasi manifest PWA dan mendaftarkan Service Worker.

Menerapkan Supabase Auth & Row Level Security (RLS).

Deployment ke Vercel/Netlify.

Uji coba lapangan (Simulated Offline Testing saat live coding bohongan).