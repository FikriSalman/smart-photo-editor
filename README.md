# Smart Photo Editor — Multi Photo Editing

Aplikasi web editor foto modern bertema *dark mode* yang fokus pada **Auto Brightness** berbasis analisis histogram gambar dan **Batch Photo Editing** hingga 10 foto dalam satu sesi.

Seluruh pemrosesan gambar berjalan **100% di sisi klien (browser)** menggunakan HTML5 Canvas API, Web Worker, dan JSZip — tanpa perlu backend atau server pemrosesan tambahan, sehingga sangat mudah dan murah untuk dihosting.

## Fitur Utama

- **Upload Foto**: Drag & drop atau pilih file (maksimal 10 foto/sesi, format `JPG`, `JPEG`, `PNG`, `WEBP`).
- **Auto Brightness Individual**: Analisis histogram Rec. 709 untuk setiap foto secara terpisah. Setelah Auto diterapkan, slider **Brightness** (`-100` s/d `+100`) tetap bebas diatur manual lengkap dengan tombol **Ke Auto** dan **Reset**.
- **Batch Photo Editing**: Terapkan Auto Brightness individual ke banyak foto sekaligus, atau salin pengaturan manual (*Hanya Brightness* / *Semua Slider*) ke foto terpilih dengan progress bar.
- **9 Slider Manual Real-Time**: Brightness, Exposure, Contrast, Highlights, Shadows, Saturation, Vibrance, Temperature, dan Sharpness.
- **Preview & Perbandingan**: Before & After (toggle/tahan + split curtain), Zoom In/Out, Fit, 1:1, dan navigasi antar foto.
- **Non-Destructive & Undo/Redo**: Setiap foto menyimpan pengaturan dan riwayat Undo/Redo sendiri (`Ctrl+Z` / `Ctrl+Y`).
- **Export Resolusi Asli**: Download satuan atau seluruh foto dalam satu file **ZIP** (`JPG`, `PNG`, `WEBP`) dengan pengaturan kualitas.

## Menjalankan di Lokal

```bash
npm install
npm run dev
```

Aplikasi berjalan di `http://localhost:5173`.

## Build Produksi & Preview

```bash
npm run build
npm run preview
```

Hasil build statis siap hosting tersimpan di folder `dist/`.

## Panduan Hosting

Aplikasi ini sudah dilengkapi konfigurasi siap pakai untuk berbagai platform:

### 1. Vercel (Paling Cepat)
File konfigurasi: `vercel.json`
- Upload proyek ke GitHub, lalu impor repository di [vercel.com](https://vercel.com).
- Framework Preset: **Vite** (terdeteksi otomatis).
- Build Command: `npm run build` | Output Directory: `dist`.
- Klik **Deploy**.

### 2. Netlify
File konfigurasi: `netlify.toml` & `public/_redirects`
- **Via Git**: Hubungkan repository di [netlify.com](https://netlify.com), pengaturan build otomatis terbaca dari `netlify.toml`.
- **Tanpa Git (Drag & Drop)**: Jalankan `npm run build`, lalu seret folder `dist/` langsung ke halaman Netlify Drop.

### 3. Cloudflare Pages
File konfigurasi: `public/_redirects`
- Hubungkan repository di Cloudflare Dashboard → **Workers & Pages** → **Pages**.
- Build command: `npm run build` | Build output directory: `dist`.

### 4. GitHub Pages (Otomatis)
File konfigurasi: `.github/workflows/deploy-pages.yml`
1. Push kode ke branch `main` di GitHub.
2. Buka **Settings → Pages → Source**, pilih **GitHub Actions**.
3. Workflow akan otomatis mem-build dan mempublikasikan aplikasi.

### 5. Docker / VPS / Cloud Run
File konfigurasi: `Dockerfile`, `nginx.conf`, `.dockerignore`

```bash
docker build -t smart-photo-editor .
docker run -d -p 8080:80 --name smart-photo-editor smart-photo-editor
```

Akses aplikasi di `http://localhost:8080`.
