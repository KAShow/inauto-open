import { createFileRoute } from "@tanstack/react-router";

import { ContactLink } from "@/components/contact-link";
import { LegalPage } from "@/components/legal-page";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — InAuto" },
      { name: "description", content: "The terms that govern your use of InAuto." },
    ],
  }),
  component: Terms,
});

function Terms() {
  const { lang } = useI18n();
  return lang === "ar" ? <TermsAr /> : <TermsEn />;
}

function TermsEn() {
  return (
    <LegalPage title="Terms of Service" updated="September 27, 2026">
      <p>
        By creating an InAuto account or connecting an Instagram account you agree to these terms.
      </p>

      <h2>The service</h2>
      <p>
        InAuto lets you automate replies to Instagram comments, direct messages and story events
        using keywords you define. It relies on Meta&apos;s Instagram API and is subject to
        Meta&apos;s availability, rate limits, and policy changes. We may modify or discontinue
        features at any time. The service is currently a free beta with usage limits.
      </p>

      <h2>Your responsibilities</h2>
      <ul>
        <li>You may only connect Instagram accounts you own or are authorized to manage.</li>
        <li>
          You are responsible for the content of the messages your automations send and must comply
          with Instagram&apos;s Community Guidelines, Meta&apos;s Platform Terms, and applicable
          law, including anti-spam rules.
        </li>
        <li>Do not use InAuto to send unsolicited, deceptive, or harmful messages.</li>
        <li>Keep your login credentials confidential.</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>
        We may suspend or terminate accounts that abuse the service, violate Meta&apos;s policies,
        or put the platform&apos;s API access at risk.
      </p>

      <h2>Disclaimer and liability</h2>
      <p>
        The service is provided &quot;as is&quot; without warranties of any kind. To the maximum
        extent permitted by law, InAuto is not liable for indirect or consequential damages, lost
        revenue, or actions taken by Meta against your Instagram account.
      </p>

      <h2>Changes</h2>
      <p>
        We may update these terms; continued use after changes are posted constitutes acceptance.
      </p>

      <h2>Contact</h2>
      <p>
        <ContactLink />
      </p>
    </LegalPage>
  );
}

function TermsAr() {
  return (
    <LegalPage title="شروط الخدمة" updated="27 سبتمبر 2026">
      <p className="text-xs text-muted-foreground">
        هذه ترجمة عربية للتسهيل؛ عند أي اختلاف تُعتمد النسخة الإنجليزية.
      </p>
      <p>بإنشاء حساب في InAuto أو ربط حساب إنستقرام فإنك توافق على هذه الشروط.</p>

      <h2>الخدمة</h2>
      <p>
        تتيح لك InAuto أتمتة الردود على تعليقات إنستقرام ورسائله الخاصة وأحداث الستوري باستخدام
        كلمات مفتاحية تحددها. تعتمد الخدمة على واجهة إنستقرام من Meta وتخضع لتوفّرها وحدود الاستخدام
        وتغييرات سياساتها. قد نعدّل الميزات أو نوقفها في أي وقت. الخدمة حالياً في مرحلة تجريبية
        مجانية بحدود استخدام.
      </p>

      <h2>مسؤولياتك</h2>
      <ul>
        <li>لا يجوز لك ربط حسابات إنستقرام إلا التي تملكها أو المخوّل بإدارتها.</li>
        <li>
          أنت مسؤول عن محتوى الرسائل التي ترسلها الأتمتة، وعليك الالتزام بإرشادات مجتمع إنستقرام
          وشروط منصة Meta والقوانين المعمول بها، بما فيها قواعد مكافحة الرسائل المزعجة.
        </li>
        <li>لا تستخدم InAuto لإرسال رسائل غير مرغوبة أو مضللة أو ضارة.</li>
        <li>حافظ على سرية بيانات دخولك.</li>
      </ul>

      <h2>الاستخدام المقبول</h2>
      <p>
        قد نعلّق أو نُنهي الحسابات التي تسيء استخدام الخدمة أو تخالف سياسات Meta أو تعرّض وصول
        المنصة إلى الواجهة للخطر.
      </p>

      <h2>إخلاء المسؤولية</h2>
      <p>
        تُقدَّم الخدمة &quot;كما هي&quot; دون أي ضمانات. إلى أقصى حد يسمح به القانون، لا تتحمل
        InAuto مسؤولية الأضرار غير المباشرة أو التبعية أو خسارة الإيرادات أو الإجراءات التي تتخذها
        Meta ضد حساب إنستقرام الخاص بك.
      </p>

      <h2>التعديلات</h2>
      <p>قد نحدّث هذه الشروط؛ ويُعد استمرارك في الاستخدام بعد نشر التعديلات قبولاً لها.</p>

      <h2>التواصل</h2>
      <p>
        <ContactLink />
      </p>
    </LegalPage>
  );
}
