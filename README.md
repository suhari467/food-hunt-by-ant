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

## Aplikasi Android

Folder `android/` membungkus game web ini menjadi aplikasi (Android 7.0 ke atas, tanpa izin apa pun, tanpa internet). File web di akar repositori disalin otomatis saat membangun, jadi cukup ubah satu tempat.

Perlu JDK 17+ dan Android SDK 36 (lewat Android Studio, atau atur `ANDROID_HOME`):

    cd android
    ./gradlew assembleDebug      # APK untuk mencoba
    ./gradlew assembleRelease    # APK rilis: app/build/outputs/apk/release/
    ./gradlew bundleRelease      # AAB untuk Google Play: app/build/outputs/bundle/release/

- **Tanda tangan:** taruh `keystore.properties` dan file `.jks` di `android/`. Keduanya diabaikan git dan tidak boleh diunggah. Tanpa keduanya, hasil rilis tidak bertanda tangan.
- **Rilis baru:** naikkan `versionCode` dan `versionName` di `android/app/build.gradle`, dan selalu pakai kunci yang sama.
- **Ikon:** ubah lalu jalankan `node android/make-icons.js`. `android/play-store-icon.png` untuk halaman Google Play.
