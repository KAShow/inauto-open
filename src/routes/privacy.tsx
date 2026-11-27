import { createFileRoute } from "@tanstack/react-router";

import { ContactLink } from "@/components/contact-link";
import { LegalPage } from "@/components/legal-page";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — InAuto" },
      { name: "description", content: "How InAuto collects, uses, and protects your data." },
    ],
  }),
  component: Privacy,
});

function Privacy() {
  const { lang } = useI18n();
  return lang === "ar" ? <PrivacyAr /> : <PrivacyEn />;
}

function PrivacyEn() {
  return (
    <LegalPage title="Privacy Policy" updated="October 9, 2026">
      <p>
        InAuto (&quot;we&quot;, &quot;us&quot;) provides Instagram automation: when someone comments
        on your posts, messages your account, or replies to or mentions you in a story, we send the
        reply you configured. You can also send one-off broadcasts to recent contacts. This policy
        explains what data we handle to do that.
      </p>

      <h2>Data we collect</h2>
      <ul>
        <li>
          <strong>Account data:</strong> your email address and password hash used to sign in.
        </li>
        <li>
          <strong>Instagram data:</strong> when you connect an Instagram professional account we
          store its Instagram user ID, username, and an access token issued by Meta. The token is
          encrypted at rest and is only used to act on your behalf (read your posts, send private
          replies and direct messages, reply to comments).
        </li>
        <li>
          <strong>Interaction data:</strong> for each comment, message, story reply or mention we
          process we store the sender&apos;s Instagram-scoped ID and username, the text received,
          the reply sent, and the outcome, so you can review activity in your dashboard. For people
          who engage with a lead campaign we also keep the direct-message thread (their messages,
          the automated messages, and your own replies) so you can follow up.
        </li>
        <li>
          <strong>Your configuration:</strong> campaigns, keywords, reply texts, and broadcasts you
          create.
        </li>
      </ul>

      <h2>How we use it</h2>
      <p>
        Only to run the automations you configure and to show you what happened. We do not sell data
        or use it for advertising. We share it only with the service providers needed to run InAuto:
        Lovable and Cloudflare (hosting), Supabase (database and sign-in), Meta&apos;s Instagram API
        (sending your replies), and Anthropic (AI replies and suggestions, only when you use them).
      </p>

      <h2>AI replies and suggestions</h2>
      <p>
        On the Leads page, InAuto can suggest how to follow up with a person. If you turn on AI
        replies for a lead campaign, it can also answer that person&apos;s direct messages
        automatically, and hands the conversation to you when they are ready to register, ask
        something the campaign facts do not cover, or ask for a human. To do this, the conversation
        with that person, the campaign&apos;s facts sheet and the campaign name are sent to
        Anthropic (Claude API). Anthropic processes this data only to return the result and does not
        use it to train its models. AI replies are off unless you turn them on for a campaign.
      </p>

      <h2>Meta platform data</h2>
      <p>
        Data received through Meta&apos;s Instagram API is used solely to provide the features
        described above, in accordance with the Meta Platform Terms and Developer Policies. We keep
        it only as long as needed to provide the service to you.
      </p>

      <h2>Retention and deletion</h2>
      <p>
        Activity logs and conversation threads are kept for 90 days. You can disconnect your
        Instagram account at any time from Settings. &quot;Delete account&quot; in Settings
        permanently removes your InAuto account with its campaigns, contacts, broadcasts, activity
        logs, and Instagram connection. Removing InAuto from your Instagram account&apos;s
        &quot;Apps and websites&quot; settings deletes the Instagram connection and the data tied to
        it. You can also contact us using the details below; we complete requests within 30 days.
      </p>

      <h2>Security</h2>
      <p>
        Access tokens are encrypted with AES-256-GCM before storage. All traffic uses HTTPS.
        Database access is restricted per user with row-level security.
      </p>

      <h2>Contact</h2>
      <p>
        Questions or deletion requests: <ContactLink />
      </p>
    </LegalPage>
  );
}

function PrivacyAr() {
  return (
    <LegalPage title="سياسة الخصوصية" updated="9 أكتوبر 2026">
      <p className="text-xs text-muted-foreground">
        هذه ترجمة عربية للتسهيل؛ عند أي اختلاف تُعتمد النسخة الإنجليزية.
      </p>
      <p>
        تقدّم InAuto (&quot;نحن&quot;) أتمتة لإنستقرام: عندما يعلّق أحدهم على منشوراتك، أو يراسل
        حسابك، أو يرد على ستوري لك أو يشير إليك فيها، نرسل الرد الذي أعددته. يمكنك أيضاً إرسال بث
        لمرة واحدة إلى جهات الاتصال الحديثة. توضّح هذه السياسة البيانات التي نتعامل معها لتحقيق ذلك.
      </p>

      <h2>البيانات التي نجمعها</h2>
      <ul>
        <li>
          <strong>بيانات الحساب:</strong> بريدك الإلكتروني وتجزئة كلمة المرور المستخدمة لتسجيل
          الدخول.
        </li>
        <li>
          <strong>بيانات إنستقرام:</strong> عند ربط حساب إنستقرام احترافي نخزّن معرّف المستخدم واسم
          المستخدم ورمز وصول (توكن) صادراً من Meta. يُشفَّر التوكن عند التخزين ولا يُستخدم إلا
          للتصرف نيابةً عنك (قراءة منشوراتك، وإرسال الردود الخاصة والرسائل، والرد على التعليقات).
        </li>
        <li>
          <strong>بيانات التفاعل:</strong> لكل تعليق أو رسالة أو رد على ستوري أو إشارة نعالجها نخزّن
          معرّف المرسل واسم المستخدم والنص المستلم والرد المرسل والنتيجة، لتتمكن من مراجعة النشاط في
          لوحة التحكم. ولمن يتفاعل مع حملة تتبّع المهتمين نحتفظ أيضاً بالمحادثة الخاصة (رسائله
          والرسائل الآلية وردودك أنت) لتتمكن من متابعته.
        </li>
        <li>
          <strong>إعداداتك:</strong> الحملات والكلمات المفتاحية ونصوص الردود وعمليات البث التي
          تنشئها.
        </li>
      </ul>

      <h2>كيف نستخدمها</h2>
      <p>
        فقط لتشغيل الأتمتة التي تعدّها ولإطلاعك على ما حدث. لا نبيع البيانات ولا نستخدمها للإعلانات.
        نشاركها فقط مع مزوّدي الخدمة اللازمين لتشغيل InAuto: Lovable و Cloudflare (الاستضافة)، و
        Supabase (قاعدة البيانات وتسجيل الدخول)، وواجهة إنستقرام من Meta (إرسال ردودك)، و Anthropic
        (الردود الذكية والمقترحة، فقط عند استخدامها).
      </p>

      <h2>الردود الذكية والمقترحة</h2>
      <p>
        في صفحة المهتمين يمكن لـ InAuto أن يقترح عليك كيف تتابع الشخص. وإذا فعّلت الردود الذكية في
        حملة تتبّع، يمكنه أيضاً الرد على رسائل هذا الشخص الخاصة تلقائياً، ويحوّل المحادثة لك عندما
        يكون جاهزاً للتسجيل أو يسأل عن شيء لا تغطيه حقائق الحملة أو يطلب التحدث مع إنسان. لذلك تُرسل
        المحادثة معه وورقة حقائق الحملة واسمها إلى Anthropic (واجهة Claude). تعالج Anthropic هذه
        البيانات فقط لإرجاع النتيجة ولا تستخدمها لتدريب نماذجها. الردود الذكية معطّلة ما لم تفعّلها
        في حملة.
      </p>

      <h2>بيانات منصة Meta</h2>
      <p>
        تُستخدم البيانات الواردة عبر واجهة إنستقرام من Meta حصراً لتقديم الميزات الموضحة أعلاه،
        وفقاً لشروط منصة Meta وسياسات المطورين. نحتفظ بها فقط طالما لزم لتقديم الخدمة لك.
      </p>

      <h2>الاحتفاظ والحذف</h2>
      <p>
        تُحفظ سجلات النشاط والمحادثات لمدة 90 يوماً. يمكنك فصل حساب إنستقرام في أي وقت من الإعدادات.
        يحذف خيار &quot;حذف الحساب&quot; في الإعدادات حسابك في InAuto نهائياً مع الحملات وجهات
        الاتصال وعمليات البث وسجلات النشاط وربط إنستقرام. إزالة InAuto من &quot;التطبيقات
        والمواقع&quot; في إعدادات حساب إنستقرام تحذف الربط والبيانات المرتبطة به. يمكنك أيضاً
        مراسلتنا عبر وسيلة التواصل أدناه، وننفّذ الطلبات خلال 30 يوماً.
      </p>

      <h2>الأمان</h2>
      <p>
        تُشفَّر رموز الوصول بخوارزمية AES-256-GCM قبل التخزين. كل الاتصالات عبر HTTPS. الوصول إلى
        قاعدة البيانات مقيّد لكل مستخدم عبر أمان مستوى الصفوف (RLS).
      </p>

      <h2>التواصل</h2>
      <p>
        للأسئلة أو طلبات الحذف: <ContactLink />
      </p>
    </LegalPage>
  );
}
