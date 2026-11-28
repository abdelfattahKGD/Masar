# مسار — Git و GitHub بالصور

نسخة Native: واجهة مسار الحالية (`ui/`) فوق Rust عن طريق Tauri 2. ديسكتوب (Windows) وأندرويد.

## الهيكل (علشان الإضافة تبقى سهلة)
- `crates/masar-core/` — المنطق بدون واجهة (مسح الفولدر، رفع الـ blobs). عليه اختبارات: `cargo test -p masar-core`
- `src-tauri/` — طبقة ربط رفيعة: كل command بيستدعي حاجة من masar-core
- `ui/` — الواجهة. `ui/js/native.js` هو الجسر الوحيد بين الواجهة و Rust
- ميزة جديدة = module في masar-core + command صغير في `src-tauri/src/lib.rs` + دالة في native.js

## البيلد
- Windows: Actions → **Desktop (Windows)** → Run workflow (أو tag `v0.1.0`). الناتج: `masar.exe` + installer.
- Android: Actions → **Android** → Run workflow. الناتج: `masar.apk`.
- محليًا: `cargo install tauri-cli --version "^2" --locked` ثم `cargo tauri dev`.

## رفع الفولدرات
زرار **"مجلد ↑"** بيفتح ديالوج اختيار فولدر حقيقي. Rust بيمسح الفولدر ويحترم `.gitignore`، بيرفع المخفي (`.github`)، ويستثني `.git` و`node_modules` وملفات النظام. الملفات بتفضل على الديسك وبتتقرأ وقت الـ Commit بس، والرفع بالتوازي (6 مرة واحدة) مع إعادة محاولة، ولو فشل يكمّل من اللي اترفع.

## قبل النشر
- اختار الترخيص (مفيش ملف LICENSE لحد ما تقرر).
- راجع `identifier` في `src-tauri/tauri.conf.json` (حاليًا `io.github.masar.app`).
