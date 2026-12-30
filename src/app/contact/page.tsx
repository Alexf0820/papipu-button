import { ContactPage } from "@/components/contact-hub/contact-page";

export const metadata = {
  title: "お問い合わせ / Contact | PapipuButton",
  alternates: { canonical: "https://www.papipubutton.com/contact" },
};

export default function Page() {
  return <ContactPage preview={process.env.VERCEL_ENV === "preview"} />;
}
