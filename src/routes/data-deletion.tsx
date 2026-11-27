import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { LegalPage } from "@/components/legal-page";
import { useI18n } from "@/lib/i18n";

// Status page linked from Meta's data-deletion callback response.
export const Route = createFileRoute("/data-deletion")({
  validateSearch: (search: Record<string, unknown>) =>
    z.object({ code: z.coerce.string().optional() }).parse(search),
  head: () => ({
    meta: [
      { title: "Data deletion — InAuto" },
      { name: "description", content: "Status of your InAuto data deletion request." },
    ],
  }),
  component: DataDeletion,
});

function DataDeletion() {
  const { code } = Route.useSearch();
  const { lang } = useI18n();
  if (lang === "ar") return <DataDeletionAr code={code} />;
  return (
    <LegalPage title="Data deletion" updated="September 27, 2026">
      {code ? (
        <p>
          Your request <strong className="font-mono">{code}</strong> was processed. The Instagram
          account was removed from InAuto together with its contacts, campaigns, broadcasts and
          activity logs.
        </p>
      ) : null}
      <h2>How to delete your data</h2>
      <p>
        Remove InAuto from Instagram (Settings → Apps and websites) and your Instagram data is
        deleted automatically. To delete your whole InAuto account, sign in and use “Delete account”
        in Settings.
      </p>
    </LegalPage>
  );
}

function DataDeletionAr({ code }: { code: string | undefined }) {
  return (
    <LegalPage title="حذف البيانات" updated="27 سبتمبر 2026">
      {code ? (
        <p>
          عولج طلبك <strong className="font-mono">{code}</strong>. أُزيل حساب إنستقرام من InAuto مع
          جهات الاتصال والحملات وعمليات البث وسجلات النشاط المرتبطة به.
        </p>
      ) : null}
      <h2>كيف تحذف بياناتك</h2>
      <p>
        أزل InAuto من إنستقرام (الإعدادات ← التطبيقات والمواقع) وستُحذف بيانات إنستقرام تلقائياً.
        لحذف حسابك في InAuto بالكامل، سجّل الدخول واستخدم &quot;حذف الحساب&quot; في الإعدادات.
      </p>
    </LegalPage>
  );
}
