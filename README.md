# InAuto

**أتمتة إنستقرام مفتوحة المصدر، بديل خفيف لـ ManyChat، بواجهة عربية وإنجليزية.**

يعلّق شخص على منشورك بكلمة معيّنة، فتصله رسالة خاصة تلقائياً.

## ماذا تفعل

- تعليق ← رسالة خاصة، مع رد علني اختياري.
- رد على الكلمات المفتاحية في الرسائل الخاصة.
- رد على تفاعلات الستوري.
- محادثات بخطوات وأزرار.
- بث لمن راسلك خلال آخر 24 ساعة.
- صفحة للمهتمين وسجل لكل ما حدث.
- اقتراحات ردود بالذكاء الاصطناعي (اختيارية، تحتاج مفتاح Anthropic).

## كيف تشغّل نسختك

| من أنت؟ | ابدأ من هنا |
|---|---|
| لست تقنياً | [الدليل خطوة بخطوة عبر Lovable](docs/setup-lovable.md) |
| لست تقنياً وتريد من يساعدك | [ركّبها بمساعدة Claude](docs/setup-claude.md) (يحتاج اشتراك Claude مدفوعاً) |
| مطوّر | [دليل المطوّرين](docs/developers.md) |

وفي كل الحالات تحتاج إلى [إعداد تطبيق Meta](docs/meta-setup.md).

ليس لديك حساب Lovable؟ [سجّل عبر هذا الرابط](https://lovable.dev/invite/TXSVME8) لتحصل على 10 أرصدة إضافية. (رابط إحالة: يحصل صاحب المشروع على أرصدة إذا اشتركت لاحقاً في خطة مدفوعة.)

## اعرف قبل أن تبدأ

- تحتاج حساب إنستقرام **احترافي** (Business أو Creator).
- إعداد تطبيق Meta هو أصعب خطوة، ولا يمكن لأي أداة أن تتجاوزها.
- خدمة حسابات **غير حساباتك** تتطلب مراجعة Meta (App Review) وقد تتطلب توثيق نشاطك التجاري.
- الاستضافة قد تكون مدفوعة حسب خطة الخدمة التي تختارها.
- أنت المسؤول عن نسختك: بيانات متابعيك، وسياسة الخصوصية، والالتزام بقواعد Meta.

## صاحب المشروع

صنع هذه الأداة **خليفة شويطر** (khalifanocode). للتواصل بخصوص المشروع عبر إنستقرام: [@khalifanocode](https://www.instagram.com/khalifanocode)

> إذا شغّلت نسختك الخاصة فأنت المسؤول عنها: **استبدل** البيانات الموجودة في `src/site.config.ts` ببياناتك قبل النشر. طلبات متابعيك بخصوص بياناتهم تُوجَّه إليك، لا إلى صاحب المشروع.

## الرخصة

© 2026 خليفة شويطر (khalifanocode)

[AGPL-3.0](https://www.gnu.org/licenses/agpl-3.0.html): استخدمها وعدّلها بحرية. وإذا قدّمت نسخة معدّلة للآخرين كخدمة عبر الإنترنت، فعليك نشر تعديلاتك بالرخصة نفسها.

هذا المشروع غير تابع لـ Meta أو Instagram أو ManyChat.

---

## English

Open-source Instagram comment-to-DM automation with an Arabic and English interface. Built with TanStack Start and Supabase. See the [developer guide](docs/developers.md) and the [Meta app setup](docs/meta-setup.md) (guides are currently in Arabic). Licensed under AGPL-3.0. Not affiliated with Meta, Instagram or ManyChat. Made by Khalifa Showaiter, [@khalifanocode on Instagram](https://www.instagram.com/khalifanocode).
