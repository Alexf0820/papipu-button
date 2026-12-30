"use client";

import { ContactForm } from "./contact-form";
import { PageHeader, usePageLanguage } from "./language";
import styles from "./contact.module.css";

export function ContactPage({ preview }: { preview: boolean }) {
  const locale = usePageLanguage("ja");
  return (
    <main className={styles.shell} lang={locale.language}>
      <PageHeader {...locale} />
      <h1>{locale.english ? "Contact" : "お問い合わせ"}</h1>
      <ContactForm english={locale.english} ready={locale.ready} preview={preview} />
    </main>
  );
}
