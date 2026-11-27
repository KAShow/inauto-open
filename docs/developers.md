# دليل المطوّرين

TanStack Start و React و Tailwind، وقاعدة بيانات Supabase (Postgres مع RLS).

## تشغيل محلي بلا حساب Meta

تحتاج Node.js 22 ومشروع Supabase.

```sh
npm install
cp .env.example .env.local   # املأ قيم Supabase و TOKEN_ENCRYPTION_KEY
npm run dev                  # http://localhost:8080
```

نفّذ ملفات `supabase/migrations` على مشروعك بترتيب أسمائها (Supabase CLI: `supabase link` ثم `supabase db push`، أو من SQL editor). تحتاج الإضافتين `pg_cron` و`pg_net`.

مع `INSTAGRAM_MOCK=true` لا يُرسل شيء إلى إنستقرام، وتظهر أداة محاكاة للأحداث. **لا تفعّله في الإنتاج**: يعطّل التحقق من توقيع الـ webhook.

## الفحوص

```sh
npm test
npx tsc --noEmit
npm run build
```

## النشر

البناء يستهدف Cloudflare افتراضياً (Nitro). اضبط متغيرات `.env.example` كأسرار على الاستضافة، ومتغيرات `VITE_*` وقت البناء. **لم يُختبر النشر خارج Lovable.**

بعد النشر سجّل أول حساب (يصبح صاحب النسخة)، وافتح `/dashboard/setup`، وانسخ SQL المهام التلقائية ونفّذه في SQL editor. يُولَّد من `src/lib/scheduled-jobs.ts` بعنوان `APP_URL` الخاص بك. تظهر الحالة «جاهز» عندما تصل مهمة كل دقيقة إلى التطبيق فعلاً (جدول `job_heartbeats`).

مسارات المهام تحت `/api/public/cron/` لأن مهام Lovable لا تستدعي غيرها. وتتحقق كلها من السر في `src/lib/cron-auth.server.ts`. مهام Lovable تقطع الطلب بعد ثوانٍ، فإذا كان المتصل Lovable يرسل `send-queued` دفعة صغيرة وينتهي، ويُنفَّذ الذكاء الاصطناعي من `/api/public/cron/analyze`. أما مع pg_cron فيعمل `send-queued` نحو 50 ثانية ويتولى الاثنين.

## طريقتا الدخول إلى إنستقرام

- **Unified login** (`src/lib/instagram/unified.server.ts`): تُستخدم إذا وُجد `INSTAGRAM_CONFIG_ID`، وهي الوحيدة المتاحة لتطبيقات Meta الجديدة. نافذة `facebook.com/dialog/oauth` بمعرّف الإعداد، ثم `me/assigned_instagram_accounts`، ثم الاشتراك في الإشعارات. الرمز رمز حساب نظام لا تنتهي صلاحيته، والطلبات إلى `graph.facebook.com`.
- **Instagram login** (`real.server.ts`): للتطبيقات القديمة. `instagram.com/oauth` و`graph.instagram.com`، ورمز صلاحيته 60 يوماً تجدّده المهمة `refresh-tokens`.

الإرسال والردود وقائمة المنشورات مشتركة بين الطريقتين (`graphCalls`)، ويختلف العنوان فقط.

الـ webhook يعالج الحدث كاملاً **قبل** أن يرد على Meta، لا في `waitUntil`. على Lovable (Cloudflare) كانت استدعاءات قاعدة البيانات بعد الرد تتوقف حتى تُلغى المهمة عند 30 ثانية. التكرار تمنعه `webhook_events`، وأي حدث يتجاوز 5 ثوانٍ يُسجَّل في السجلات بعبارة `slow event`.

## أين تجد ماذا

| المسار | المحتوى |
|---|---|
| `src/lib/automation` | محرك المطابقة والردود |
| `src/lib/instagram` | واجهة إنستقرام (حقيقية وتجريبية) |
| `src/routes/api` | الـ webhook و OAuth والمهام المجدولة |
| `src/site.config.ts` | اسم المشغّل وبريده ورابط المصدر |
