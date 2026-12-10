# المقر الافتراضي — نسخة السيرفر

الواجهة زي ما هي، والبيانات بتتخزن في قاعدة بيانات D1 على Cloudflare (SQLite حقيقية) بدل المتصفح.

## الملفات
- `src/worker.js` — يقدّم الواجهة الثابتة من `assets` وبيقدّم API بسيط:
  - `GET /api/health` — فحص سريع (عام).
  - `GET /api/state` — كل حالة المقر (محتاج مفتاح).
  - `PUT /api/state` — استبدال كامل للحالة (محتاج مفتاح).
  - `POST /api/claim` — أول تشغيل فقط: بيحفظ هاش المفتاح اللي تختاره (SHA-256).
- `wrangler.toml` — إعداد الـ Worker وربط قاعدة البيانات. مفيش أي توكن أو سر جوه الملف.

## النشر
```
npm i
npx wrangler d1 create virtual-office   # حط الـ database_id في wrangler.toml
npx wrangler deploy
```

الجدول بيتعمل أوتوماتيك أول ما الـ Worker يشتغل. المفتاح بيتحفظ كـ hash بس، ومش بيتبعت لأي حد.
