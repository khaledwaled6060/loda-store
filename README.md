# متجر لودا — Loda Store

منصة عربية (RTL) لتوزيع تطبيقات iOS **المصرّح بها**، مبنية على Cloudflare Workers + D1 + R2، مع لوحة إدارة ومغذيات جاهزة لـ AltStore وSideStore وFeather وESign.

> **السياسة القانونية:** لا يستضيف متجر لودا تطبيقات مقرصنة أو معدّلة أو غير مصرّح بتوزيعها. يُسمح برفع الملفات التي تملك حق توزيعها أو حصلت على إذن صاحب التطبيق فقط، مع توثيق المصدر والرخصة. يبقى الكتالوج فارغًا حتى توفير ملفات IPA قانونية.

## المزايا الرئيسية

- **اكتشاف متقدم:** بحث فوري بالعربية المُطبيّعة مع اقتراحات، تصنيفات، ترتيب (المميّز، الأحدث، الأكثر تنزيلًا، الاسم، الإصدارات)، مفضلة محلية، وتطبيقات ذات صلة.
- **مدير تنزيلات حقيقي:** تقدّم بالبايتات، السرعة والوقت المتبقي، إيقاف مؤقت واستئناف عبر `Range`، إعادة محاولة تلقائية، تحقق SHA-256 من البصمة، وسجل تنزيلات محلي (IndexedDB) مع إدارة المساحة. لا يُدّعى أن الملف مُثبّت بعد تنزيله.
  - **حدود التحقق من البصمة:** يُحسب SHA-256 في المتصفح فقط للملفات ≤ 128 ميجابايت (تُخزَّن مؤقتًا في الذاكرة ولا تُحفظ إلا بعد مطابقة البصمة مع D1). الملفات الأكبر من 128 ميجابايت تُفوَّض مباشرة إلى مدير تنزيلات المتصفح دون تحقق محلي من البصمة؛ يبقى التحقق الخادمي مطبّقًا عند رفع الملف.
- **أقسام الواجهة:** تطبيقات مميّزة، رائجة/الأكثر تنزيلًا، حديثًا، تفاصيل الإصدارات ولقطات الشاشة، وضع داكن/فاتح، حالات تحميل وسkeleton وفراغ وخطأ.
- **إدارة كاملة:** رفع IPA متعدد الأجزاء مع فحص ZIP وInfo.plist ومطابقة `bundleId`، إدارة التطبيقات والإصدارات والأيقونات والصور والتصنيفات والإعدادات، تحليلات، سجل تدقيق، نسخ احتياطية، وفحص صحة النظام.
- **صلاحيات المشرفين:** أدوار `owner` و`editor` و`viewer` مع إدارة الحسابات وإنهاء الجلسات وحماية العمليات الحساسة.

## الموقع المنشور

- الواجهة: <https://loda.loda-store.workers.dev>
- لوحة الإدارة: <https://loda.loda-store.workers.dev/admin>
- مغذّي AltStore / SideStore: <https://loda.loda-store.workers.dev/feeds/altstore.json>
- مغذّي Feather / ESign: <https://loda.loda-store.workers.dev/feeds/feather-esign.json>
- المغذّي الرئيسي: <https://loda.loda-store.workers.dev/feeds/master.json>
- فحص الصحة: <https://loda.loda-store.workers.dev/api/health>

## البنية التقنية

| الطبقة | التقنية |
| --- | --- |
| الواجهة | React + Vite + TypeScript، CSS مخصّص، Cairo + IBM Plex Sans Arabic |
| الخادم | Hono على Cloudflare Workers، مع `assets` ثابتة |
| قاعدة البيانات | Cloudflare D1 (`loda-store`) |
| التخزين | Cloudflare R2 (`loda-ipa`) لملفات IPA والأيقونات والصور والنسخ الاحتياطية |
| التنزيل | مسار `/d/:slug/:version` مع دعم `Range` وتتبع تنزيلات `GET` فقط |
| المغذيات | تُولَّد ديناميكيًا من D1 في كل طلب، دون بيانات وهمية |
| الجدولة | Cron `0 3 * * *` لتنظيف الجلسات والرفوعات القديمة |

## التطوير المحلي

```bash
npm install
cp .dev.vars.example .dev.vars   # ضع SETUP_TOKEN طويلًا وعشوائيًا
npm run db:migrate:local
npm run dev:all                  # Wrangler على 8787 + Vite على 5173
```

أو بشكل منفصل: `npm run dev:worker` و`npm run dev`.

أوامر التحقق:

```bash
npm run typecheck
npm test          # 49 اختبارًا عبر node:test + tsx
npm run build
```

## النشر على Cloudflare

### الطريقة القياسية (Wrangler)

```bash
source ~/.config/loda/cloudflare.env   # متغيرات CLOUDFLARE_API_TOKEN و CLOUDFLARE_ACCOUNT_ID
export SETUP_TOKEN="<token-عشوائي-طويل>"
npm run db:migrate:remote
npm run deploy
```

بعد أول نشر، افتح `/admin` وأنشئ حساب المشرف باستخدام `SETUP_TOKEN`، ثم احذف السر لتعطيل الإعداد الأولي:

```bash
npx wrangler secret delete SETUP_TOKEN --name loda
```

### بديل REST API (`npm run deploy:api`)

إن تعذّر Wrangler في بيئة مقيّدة، ينشر السكربت `scripts/deploy-api.mjs` الأصول والعامل والإعدادات وworkers.dev والـ Cron مباشرة عبر Cloudflare REST API:

```bash
source ~/.config/loda/cloudflare.env
SETUP_TOKEN="<token>" npm run deploy:api
```

### GitHub Actions

يوجد سير عمل في `.github/workflows/deploy.yml` يشغّل `typecheck` و`npm test` و`npm run build` عند كل دفع إلى `main`، ثم يطبّق ترحيلات D1 وينشر العامل إذا توفرت الأسرار التالية في إعدادات المستودع:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

عند أول نشر على حساب جديد فقط، أضف سرًا مؤقتًا `SETUP_TOKEN` وأنشئ حساب المشرف عبر `/admin`، ثم احذفه من GitHub وCloudflare لتعطيل الإعداد الأولي.

### المتغيرات والأسرار

| الاسم | النوع | الوصف |
| --- | --- | --- |
| `SETUP_TOKEN` | secret | رمز لمرة واحدة لإنشاء أول حساب مشرف؛ يُحذف بعد الإعداد |
| `LODA_PUBLIC_URL` | var | الرابط العام المستخدم داخل المغذيات (افتراضيًا origin الطلب) |
| `LODA_CDN_DOMAIN` | var | نطاق R2/CDN اختياري؛ عند ضبطه يعيد `/d/` التوجيه إليه بعد التتبع |
| `APP_ORIGIN` | var | مصدر إضافي مسموح به لطلبات الإدارة أثناء التطوير |

لا تضع أي مفاتيح أو أسرار في الكود أو في المستودع؛ تُحفظ بيانات الاعتماد في `~/.config/loda/cloudflare.env` بصلاحيات `600`.

## رفع التطبيقات

1. أنشئ التطبيق بـ `bundleId` واسم ووصف وتصنيف ورخصة ومصدر قانوني موثّق.
2. ارفع أيقونة وصورًا اختيارية.
3. ابدأ جلسة رفع IPA: ي hashing الملف في المتصفح بـ SHA-256، ثم رفع أجزاء 8 MiB عبر العامل، ثم فحص بنية ZIP و`Payload/*.app/Info.plist` ومطابقة `CFBundleIdentifier`.
4. انشر الإصدار والتطبيق بعد التأكد من الحقوق القانونية.

### تحميل كتالوج قانوني دفعة واحدة

ضع ملفات IPA المصرّح بها وصورها داخل مجلد `catalog/` وأنشئ `catalog/manifest.json` وفق البنية الموضّحة في ترويسة `scripts/import-catalog.mjs`، ثم شغّل:

```bash
npm run catalog:import -- catalog/manifest.json
```

يتحقق السكربت محليًا من بنية ZIP و`Info.plist` ومطابقة `bundleId` وبصمة SHA-256 قبل الرفع، ثم ينشئ التطبيقات والإصدارات وينشرها عبر واجهة الإدارة. لا يُنشر أي تطبيق إلا إذا توفرت ملفاته القانونية الفعلية.

## النسخ الاحتياطي والاستعادة

- **لقطة JSON تلقائية/يدوية في R2:** من «النسخ الاحتياطية» في لوحة الإدارة، ويُحتفظ بآخر 30 نسخة تحت `backups/`.
- **تصدير SQL لقاعدة D1:**

```bash
node scripts/backup-d1.mjs --remote
node scripts/backup-d1.mjs --local
```

- **الاستعادة:** استخدم ملف SQL مع `wrangler d1 execute loda-store --remote --file=backups/d1-....sql`، أو أعد استيراد لقطة JSON عبر واجهة الإدارة/الـ API. احتفظ بالنسخ في مكان آمن لأنها تحتوي على تجزئة كلمة مرور المشرف.

## بنية المشروع

```text
src/client/     واجهة المتجر ولوحة الإدارة (React + CSS مخصّص)
src/worker/     العامل: المسارات، المصادقة، الرفع، التحقق من IPA، المغذيات، النسخ
src/shared/     أنواع البيانات ومخططات Zod والتنسيق والبحث العربي
migrations/     ترحيل D1
scripts/        أدوات التطوير والنشر والنسخ الاحتياطي
tests/          اختبارات الوحدات
public/         الأصول والخطوط
```

## الترخيص

MIT — مع الالتزام بسياسة المصادر والحقوق الموضّحة أعلاه.
