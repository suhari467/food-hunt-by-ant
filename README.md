# food-hunt-by-ant

## Semut Warna

Game puzzle web tanpa proses build. Buka `index.html` di peramban untuk memainkannya.

- `js/pictures.js`: palet warna, gambar, pola mozaik, dan latar. Tambah gambar baru di `PICTURES`.
- `js/engine.js`: aturan main dan pembuat level (nomor level = benih acak). `MAX_LEVEL` mengatur jumlah level, `targetRate` dan `avg` di `makeLevel` mengatur kesulitan.
- `js/game.js`: tampilan, animasi, suara, dan simpanan progres.

Mengubah gambar atau pembuat level juga mengubah isi level yang sudah ada.

Uji:

    node test/levels.test.js 1 500    # tiap level bisa diselesaikan, jumlah semut pas, gambar unik
    node test/play.test.js            # memainkan game di peramban (perlu Playwright)
