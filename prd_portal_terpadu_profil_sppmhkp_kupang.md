# Product Requirements Document (PRD)

**Nama Proyek:** Portal Terpadu & Profil Digital Stasiun PPMHKP Kupang  
**Instansi:** Stasiun Pengendalian dan Pengawasan Mutu Hasil Kelautan dan Perikanan (SPPMHKP) Kupang – BPPMHKP KKP  
**Platform Hosting:** InfinityFree (Free Tier)  
**Model Aplikasi:** Static Web App (Tanpa Panel Admin & Tanpa Database)  
**Versi:** 2.0 (Final)  
**Tanggal:** 23 Desember 2026  

---

## 1. Latar Belakang & Tujuan

### Latar Belakang
Pegawai Stasiun PPMHKP Kupang saat ini mengoperasikan 6 sistem kerja internal berbasis Google Apps Script / Google Sites pada tautan yang terpisah. Di samping itu, dibutuhkan media informasi profil instansi yang selaras dengan laman resmi KKP serta sarana visualisasi spasial untuk menampilkan titik lokasi sebaran **Kampung Nelayan Merah Putih (KNMP)** di wilayah Provinsi Nusa Tenggara Timur (NTT).

### Tujuan Utama
1. **Sentralisasi Akses Sistem:** Menyediakan satu halaman portal (*single gateway*) agar pegawai dapat membuka 6 aplikasi internal dengan cepat melalui komputer maupun *smartphone*.
2. **Informasi Profil Resmi:** Menyajikan profil ringkas Stasiun PPMHKP Kupang yang mengacu pada data resmi KKP.
3. **Pemetaan Geospasial KNMP:** Menampilkan peta interaktif Provinsi NTT lengkap dengan titik koordinat sebaran lokasi KNMP dan informasi detail tiap lokasi.
4. **Efisiensi & Keamanan Hosting:** Berjalan sangat ringan di **InfinityFree** tanpa beban database, tanpa risiko celah keamanan login/SQL Injection, dan mudah diperbarui cukup dengan mengedit file teks (JSON).

---

## 2. Arsitektur Teknologi (100% Kompatibel InfinityFree)

| Lapisan | Teknologi | Alasan Pemilihan |
| :--- | :--- | :--- |
| **Struktur Halaman** | **HTML5 Murni (`index.html`)** | Tidak butuh proses *server-side* PHP; loading halaman sangat cepat. |
| **CSS Framework** | **Tailwind CSS (via CDN)** | Desain modern, responsif, tanpa perlu mengunggah ribuan file `node_modules`. |
| **Logika Frontend** | **Vanilla JavaScript (ES6)** | Menangani filter/pencarian kartu aplikasi dan memuat data peta dari JSON. |
| **Peta Interaktif** | **Leaflet.js (via CDN)** + OpenStreetMap Tiles | Gratis tanpa API Key, ringan, mendukung *custom marker*, *popup*, dan navigasi *flyTo*. |
| **Penyimpanan Data** | **File JSON Statis (`data/*.json`)** | Menggantikan database MySQL sepenuhnya. Bebas limit koneksi dan mudah diedit langsung di File Manager InfinityFree. |
| **Ikon & Font** | **Lucide Icons (CDN)** + **Google Fonts (Plus Jakarta Sans)** | Tampilan profesional dan tajam di semua ukuran layar. |

---

## 3. Target Pengguna

1. **Pegawai Internal SPPMHKP Kupang:** Membutuhkan akses 1-klik ke 6 sistem operasional harian (SKP, Analisis, Lembur, Surat Tugas, KGB, dan Arsip).
2. **Masyarakat / Stakeholder / Tamu Dinas:** Membutuhkan profil resmi instansi, kontak layanan, dan informasi titik lokasi sebaran KNMP di NTT.
3. **Pengelola Web (Admin Teknis):** Memperbarui tautan sistem atau koordinat KNMP dengan mengedit file `data/apps.json` dan `data/knmp-ntt.json` secara langsung melalui File Manager InfinityFree.

---

## 4. Spesifikasi Fitur & Kebutuhan Fungsional

### 4.1. Navigasi Utama (Sticky Navbar)
* Menampilkan Logo KKP + Judul **Stasiun PPMHKP Kupang – BPPMHKP**.
* Menu navigasi: *Beranda*, *Profil*, *Portal Aplikasi*, *Peta KNMP NTT*, dan *Kontak*.
* Mendukung menu *hamburger* untuk tampilan *mobile*.

### 4.2. Hero & Profil Instansi
Mengacu pada laman resmi `https://kkp.go.id/unit-kerja/bppmhkp/upt/stasiun-ppmhkp-kupang.html`:
* **Identitas:** Stasiun Pengendalian dan Pengawasan Mutu Hasil Kelautan dan Perikanan Kupang.
* **Tugas Pokok:** Pelaksanaan penjaminan mutu dan keamanan hasil kelautan dan perikanan di wilayah Provinsi Nusa Tenggara Timur.
* **Pimpinan:** Kepala Stasiun – **Tumpak Benny Sari Alam Haro**.
* **Tautan Layanan Publik:** Tombol akses ke **SIAPMUTU** dan **Informasi Publik**.
* **Kontak Resmi:** Telepon `(0380) 8479044` | Email `sppmhkp.kupang@kkp.go.id`.

### 4.3. Portal Aplikasi Pegawai (App Launcher)
Menampilkan 6 kartu aplikasi yang dimuat secara dinamis dari file `data/apps.json`:

| No | Nama Aplikasi | Kategori | Tautan Tujuan |
| :--- | :--- | :--- | :--- |
| 1 | **Portal Inspeksi SKP** | Kepegawaian | `https://sites.google.com/view/sistem-otomatisasi-skp/` |
| 2 | **Dashboard Analisis** | Analisis & Data | `https://sites.google.com/view/dashboard-analisishkkp` |
| 3 | **SOSL (Otomasi Bukti Lembur)** | Kepegawaian | `https://sites.google.com/view/sistem-otomasi-bukti-lembur/sistem-otomasi-bukti-lembur` |
| 4 | **E-Surat Pengajuan Tugas** | Persuratan | `https://sites.google.com/view/e-suratpengajuan-tugas/surat-tugas` |
| 5 | **E-KGB (Sistem Otomasi KGB)** | Kepegawaian | `https://sites.google.com/view/e-kenaikangaji-baru/e-kgb` |
| 6 | **SI-ARSIP BPPMHKP Kupang** | Persuratan | `https://sites.google.com/view/siarsip-bppmhkp/si-arsip` |

**Fitur Interaktif pada Portal:**
* **Kolom Pencarian Cepat (*Live Search*):** Pegawai dapat mengetik kata kunci (misal: "lembur", "kgb", "arsip") untuk menyaring kartu secara instan.
* **Filter Kategori:** Tombol filter (*Semua*, *Kepegawaian*, *Persuratan*, *Analisis & Data*).
* Semua tautan dibuka di tab baru (`target="_blank" rel="noopener noreferrer"`).

### 4.4. Peta Interaktif Sebaran KNMP Provinsi NTT
* **Titik Pusat Peta:** Provinsi NTT (`lat: -8.65`, `lng: 121.08`, *zoom* `7`).
* **Marker Kantor:** Titik khusus lokasi Kantor Stasiun PPMHKP Kupang.
* **Marker Sebaran KNMP:** Dimuat dari file `data/knmp-ntt.json`. Setiap titik memiliki *popup* yang memuat:
  * Nama KNMP / Desa
  * Kabupaten / Kota & Kecamatan
  * Status Lokasi (misal: *Aktif / Eksisting*, *Pembangunan*, *Usulan*)
  * Koordinat (`Lat, Lng`)
  * Keterangan singkat
* **Panel Samping (Sidebar Daftar Lokasi):** Menampilkan daftar KNMP yang dapat difilter berdasarkan **Kabupaten/Kota**. Jika nama lokasi diklik, peta otomatis bergeser dan *zoom* (`flyTo`) ke titik tersebut serta membuka *popup*-nya.

### 4.5. Footer
* Tautan ke portal resmi Kementerian Kelautan dan Perikanan (`kkp.go.id`) dan informasi kontak kantor.
* Hak cipta: `© 2026 Stasiun PPMHKP Kupang - BPPMHKP KKP`.

---

## 5. Struktur Folder & File (Hanya 7 File Utama)

Sangat hemat *inodes* (batas InfinityFree adalah ~30.000 file):

```text
htdocs/
├── index.html              # Halaman utama (Profil, Portal Aplikasi, Peta KNMP)
├── assets/
│   ├── css/
│   │   └── custom.css      # Styling tambahan & transisi tema KKP
│   ├── js/
│   │   ├── app.js          # Fetch & filter kartu aplikasi dari apps.json
│   │   └── map.js          # Inisialisasi Leaflet.js & render marker dari knmp-ntt.json
│   └── img/
│       └── logo-kkp.webp   # Logo resmi KKP (ukuran terkompresi < 100 KB)
└── data/
    ├── apps.json           # Database statis 6 tautan sistem internal
    └── knmp-ntt.json       # Database statis koordinat & detail sebaran KNMP di NTT
```

### Skema File `data/apps.json`
```json
[
  {
    "id": "skp",
    "nama": "Portal Inspeksi SKP",
    "kategori": "Kepegawaian",
    "deskripsi": "Otomatisasi dan portal inspeksi Sasaran Kinerja Pegawai (SKP).",
    "url": "https://sites.google.com/view/sistem-otomatisasi-skp/",
    "icon": "clipboard-check"
  }
]
```

### Skema File `data/knmp-ntt.json`
```json
[
  {
    "id": "knmp-01",
    "nama": "KNMP Contoh Kupang",
    "kabupaten": "Kabupaten Kupang",
    "kecamatan": "Kupang Tengah",
    "status": "Eksisting",
    "lat": -10.042298,
    "lng": 123.608497,
    "keterangan": "Titik lokasi Kampung Nelayan Merah Putih."
  }
]
```

---

## 6. Panduan Desain Visual (UI/UX)

* **Palet Warna (Tema Kelautan KKP):**
  * Primary: `#0B2C5F` (*Ocean Navy Blue*)
  * Secondary: `#0E7490` (*Marine Teal*)
  * Accent: `#D97706` (*Amber Gold* untuk tombol aksi utama)
  * Background: `#F8FAFC` (*Light Slate*)
* **Layout Responsif:**
  * Grid aplikasi: 1 kolom (HP), 2 kolom (Tablet), 3 kolom (Desktop).
  * Peta NTT & daftar lokasi: Bertumpuk vertikal di HP, berdampingan (*sidebar + map*) di Desktop.

---

## 7. Kebutuhan Non-Fungsional & Deployment

1. **Performa:** Menggunakan aset terkompresi (WebP) dan CDN agar halaman termuat cepat (sekitar 1–2 detik pada jaringan 4G).
2. **Keamanan:** Karena tidak ada database dan tidak ada form login, tidak ada risiko *SQL Injection* atau peretasan sesi admin.
3. **Pemeliharaan:** Untuk menambah link baru atau titik KNMP baru, cukup edit `data/apps.json` atau `data/knmp-ntt.json` melalui File Manager InfinityFree lalu simpan.
4. **Deployment:** Cukup unggah seluruh isi folder ke dalam direktori `htdocs/` pada akun hosting InfinityFree.