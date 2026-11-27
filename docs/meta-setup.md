# إعداد تطبيق Meta

هذه أصعب خطوة. خصّص لها وقتاً هادئاً. أسماء الأزرار في Meta تتغير من وقت لآخر.

الروابط ورمز التحقق المطلوبة أدناه تجدها جاهزة للنسخ في صفحة **إعداد الخادم** داخل موقعك.

> **جُرّبت هذه الخطوات كاملة على تطبيق Meta جديد (27 نوفمبر 2026):** ربط الحساب، ووصول تعليق من حساب آخر، وإرسال الرسالة الخاصة. كل ذلك دون مراجعة Meta (App Review)، وبحساب إنستقرام يملكه صاحب التطبيق.

## قبل أن تبدأ

- **حساب إنستقرام احترافي** (Business أو Creator)، وتعرف كلمة مروره. ستحتاج الدخول إليه من تطبيق إنستقرام في الخطوة 7.
- **حساب تجاري في Meta** (Business portfolio). تطلبه Meta عند إنشاء التطبيق، ويكفي حساب غير موثّق.

## 1. أنشئ التطبيق

1. افتح [developers.facebook.com/apps](https://developers.facebook.com/apps) واضغط **Create App**.
2. اختر حالة الاستخدام **Manage messaging & content on Instagram**.
3. اربطه بحسابك التجاري حين تطلب Meta ذلك. في تجربتنا كان حساب إنستقرام مضافاً إلى الحساب التجاري نفسه.
4. اضغط **Create app**.

> التطبيقات الجديدة تعرض الرسالة «API setup with Instagram login is not available for newer apps». هذا متوقع، والأداة تدعم الطريقة البديلة **Unified login** المشروحة هنا.

## 2. إعداد الدخول (Unified login)

1. من **Use cases** اضغط **Customize** بجانب **Manage messaging & content on Instagram**، ثم اختر **API setup with Unified login**.
2. في **1. Configure your app**:
   - أنشئ إعداداً (configuration) من قالب Meta لإنستقرام. يظهر بعدها باسم **Instagram API (Unified Login)** ومعه **Configuration ID**.
   - في **Register a new redirect URL** الصق **رابط إعادة التوجيه** من صفحة الإعداد، ثم **Save**.
3. انسخ **Configuration ID**، وأضفه في أسرار استضافتك باسم `INSTAGRAM_CONFIG_ID`. وجود هذا المفتاح هو ما يشغّل طريقة الدخول الجديدة.

لا تحتاج الخطوة **2. Generate access tokens** في الصفحة نفسها. الأداة تأخذ الرمز حين تربط حسابك، وهو رمز لا تنتهي صلاحيته.

## 3. Webhooks

في **3. Configure webhooks** من الصفحة نفسها:

1. الصق **رابط الـ Webhook** و**رمز التحقق** من صفحة الإعداد، ثم **Verify and save**.
2. اشترك في: `comments` و`messages` و`messaging_postbacks`.

## 4. المفتاحان

من **App settings** ثم **Basic**:

- **App ID** ← أضفه باسم `INSTAGRAM_APP_ID`.
- **App secret** (اضغط **Show**) ← أضفه باسم `INSTAGRAM_APP_SECRET`.

> المفتاح السري مكانه شاشة أسرار الاستضافة فقط. لا تلصقه في أي محادثة. إن ظهر في مكان آخر فاضغط **Reset** بجانبه في Meta وضع الجديد.

## 5. حوّل التطبيق إلى Live

**بدون هذه الخطوة لا تصل تعليقات الآخرين.** في وضع Development لم يصلنا تعليق حساب آخر، ووصل فور التحويل.

1. في **App settings** ثم **Basic** املأ:

   | الحقل | القيمة |
   |---|---|
   | Privacy policy URL | `https://موقعك/privacy` |
   | Terms of Service URL | `https://موقعك/terms` |
   | User data deletion | اختر **Data deletion instructions URL** وضع `https://موقعك/data-deletion` |
   | Category | **Business and pages** |

2. اضغط **Save Changes**.
3. افتح **Publish** من القائمة الجانبية. يجب أن تظهر «All required settings are complete». اضغط **Publish**.

لم تطلب Meta مراجعة لهذا التحويل. الخطوة **4. Complete App Review** في صفحة Unified login لم نحتجها لحسابنا.

## 6. اربط حسابك

من صفحة **الإعدادات** في موقعك اضغط **ربط إنستقرام**. تُفتح نافذة **Facebook Login for Business**:

1. اختر **حساب إنستقرام** الذي تريد ربطه. إن ظهر حساب إعلانات فلا حاجة لاختياره.
2. وافق حتى النهاية، فتعود إلى صفحة الإعدادات وحسابك «نشط».

## 7. اسمح بالرسائل من تطبيق إنستقرام

**بدون هذه الخطوة ترفض Meta كل رسالة خاصة** بهذا الخطأ:

> The account owner has disabled access to Instagram Direct Messaging Outside of Instagram App.

ادخل إلى تطبيق إنستقرام **بحسابك المربوط**، ثم: **الإعدادات والنشاط** ← **الرسائل والردود على القصص** ← **عناصر التحكم في الرسائل** ← **الأدوات المتصلة** ← شغّل **السماح بالوصول إلى الرسائل** (Allow access to messages).

هذا المفتاح موجود في تطبيق إنستقرام فقط. لم نجده في Meta Business Suite. نسيت كلمة المرور؟ اطلب رابط دخول من [instagram.com/accounts/password/reset](https://www.instagram.com/accounts/password/reset/).

## 8. جرّب

1. أنشئ حملة: تعليق بكلمة مثل «السعر» ← رسالة خاصة.
2. علّق بالكلمة من **حساب آخر**. تعليقك على منشورك يُتجاهل.
3. افتح **النشاط**: يجب أن يظهر «أُرسل»، وتصل الرسالة إلى صندوق الحساب الآخر.

## إذا لم يعمل

| ما تراه | السبب |
|---|---|
| لا يظهر شيء في «النشاط» بعد التعليق | التطبيق ما زال في Development (الخطوة 5)، أو Webhooks غير مشترَكة (الخطوة 3) |
| «النشاط» يعرض فشلاً بخطأ `disabled access to Instagram Direct Messaging` | الخطوة 7 |
| فشل الربط | أن رابط إعادة التوجيه في Meta يطابق ما في صفحة الإعداد حرفياً، وأن `INSTAGRAM_CONFIG_ID` مضاف وأعدت النشر |
| «No Instagram account was shared» عند الربط | لم تختر حساب إنستقرام في نافذة الدخول. اربط من جديد واختره |

## خدمة حسابات غيرك

جرّبنا الأداة بحساب إنستقرام يملكه صاحب تطبيق Meta. خدمة حسابات أشخاص آخرين تتطلب حسب توثيق Meta مستوى **Advanced Access** عبر مراجعة التطبيق (App Review)، وقد تتطلب توثيق نشاطك التجاري. هذا لم نجرّبه.

## تطبيق قديم فيه «Instagram login»

إن كان تطبيقك أُنشئ قبل هذا التغيير وما زال يعرض **API setup with Instagram login**، فالأداة تعمل به أيضاً: لا تضف `INSTAGRAM_CONFIG_ID`، واستخدم **Instagram app ID** و**Instagram app secret** من إعدادات Instagram business login، وضع رابط إعادة التوجيه في **Business login settings**.
