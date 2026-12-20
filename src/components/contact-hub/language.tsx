"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import styles from "./contact.module.css";

type Language = "ja" | "en";

function subscribe(onChange: () => void) {
  window.addEventListener("languagechange", onChange);
  return () => window.removeEventListener("languagechange", onChange);
}

function browserLanguage(): Language {
  return /^ja\b/i.test(navigator.language) ? "ja" : "en";
}

// No browser access during SSR. The first client snapshot enables the form.
export function usePageLanguage(fallback: Language) {
  const detected = useSyncExternalStore(subscribe, browserLanguage, () => null);
  const [choice, setChoice] = useState<Language>();
  const language = choice ?? detected ?? fallback;
  const english = language === "en";
  const toggle = () => setChoice(english ? "ja" : "en");
  return { language, english, ready: detected !== null, toggle };
}

export function PageHeader({ english, ready, toggle }: ReturnType<typeof usePageLanguage>) {
  return (
    <header className={styles.header}>
      <Link href="/" lang="en">← PapipuButton</Link>
      {ready && (
        <button type="button" onClick={toggle} lang={english ? "ja" : "en"}>
          {english ? "日本語" : "English"}
        </button>
      )}
    </header>
  );
}
