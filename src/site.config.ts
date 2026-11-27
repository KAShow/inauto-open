// Who runs this copy. RUNNING YOUR OWN COPY? Replace these with your details
// before publishing: the footer, privacy policy and terms pages show them, so
// otherwise your visitors would contact the project author instead of you.
// Meta's App Review also requires your real contact there.
//
// In Lovable you can simply ask the chat: "set contactEmail in site.config.ts to ...".
export const SITE: {
  operatorName: string;
  contactEmail: string;
  contactInstagram: string;
  sourceCodeUrl: string;
} = {
  operatorName: "khalifanocode",
  contactEmail: "",
  // Username without "@". Shown only while contactEmail is empty.
  contactInstagram: "khalifanocode",
  // AGPL-3.0: if you change the code and offer it to others as a service, link
  // to your version of the source here.
  sourceCodeUrl: "https://github.com/KAShow/inauto-open",
};

export const CONTACT: { label: string; href: string } | null = SITE.contactEmail
  ? { label: SITE.contactEmail, href: `mailto:${SITE.contactEmail}` }
  : SITE.contactInstagram
    ? {
        label: `Instagram @${SITE.contactInstagram}`,
        href: `https://www.instagram.com/${SITE.contactInstagram}`,
      }
    : null;
