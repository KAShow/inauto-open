import { CONTACT } from "@/site.config";

// How visitors reach whoever runs this copy (see src/site.config.ts).
export function ContactLink() {
  if (!CONTACT) return <>—</>;
  return (
    <a href={CONTACT.href} dir="ltr" className="underline-offset-4 hover:underline">
      {CONTACT.label}
    </a>
  );
}
