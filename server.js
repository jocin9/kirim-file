const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Pastikan folder uploads selalu ada saat server menyala
if (!fs.existsSync('./uploads')) {
  fs.mkdirSync('./uploads');
}

app.use(express.json());
app.use(express.static('public'));

// Fungsi pembuat kode unik 6 karakter (tanpa huruf/angka yang mirip seperti O/0/I/1)
function buatKodeUnik() {
  const karakter = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let hasil = '';
  for (let i = 0; i < 6; i++) {
    hasil += karakter.charAt(Math.floor(Math.random() * karakter.length));
  }
  return hasil;
}

// Konfigurasi penyimpanan file sementara (maksimal 15 MB)
const storage = multer.diskStorage({
  destination: './uploads/',
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 15 * 1024 * 1024 } // Batas 15 MB
});

const databaseSementara = new Map();

// API Upload (Host)
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Pilih file terlebih dahulu.' });
  }

  let kode = buatKodeUnik();
  while (databaseSementara.has(kode)) {
    kode = buatKodeUnik(); // Pastikan kode tidak bentrok
  }

  const kadaluarsa = Date.now() + 15 * 60 * 1000; // Berlaku 15 menit

  databaseSementara.set(kode, {
    originalName: req.file.originalname,
    path: req.file.path,
    expiresAt: kadaluarsa
  });

  res.json({ success: true, code: kode });
});

// API Download (Penerima)
app.get('/api/download/:code', (req, res) => {
  const kode = req.params.code.toUpperCase();
  const dataFile = databaseSementara.get(kode);

  if (!dataFile) {
    return res.status(404).send('<h3>Kode salah atau file sudah kadaluarsa.</h3><a href="/">Kembali</a>');
  }

  if (Date.now() > dataFile.expiresAt) {
    fs.unlink(dataFile.path, () => {});
    databaseSementara.delete(kode);
    return res.status(410).send('<h3>Waktu unduh sudah habis (kadaluarsa).</h3><a href="/">Kembali</a>');
  }

  res.download(dataFile.path, dataFile.originalName);
});

// Pembersih otomatis setiap 5 menit agar penyimpanan tidak penuh
setInterval(() => {
  const sekarang = Date.now();
  for (const [kode, data] of databaseSementara.entries()) {
    if (sekarang > data.expiresAt) {
      fs.unlink(data.path, () => {});
      databaseSementara.delete(kode);
    }
  }
}, 5 * 60 * 1000);

app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});