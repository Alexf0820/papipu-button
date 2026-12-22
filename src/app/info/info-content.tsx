"use client";

import Link from "next/link";
import { PageHeader, usePageLanguage } from "@/components/contact-hub/language";
import styles from "@/components/contact-hub/contact.module.css";

export function InfoContent() {
  const locale = usePageLanguage("en");
  const { english } = locale;
  return (
    <main className={`${styles.shell} ${styles.info}`} lang={locale.language}>
      <PageHeader {...locale} />
      <h1>{english ? "About PapipuButton" : "PapipuButtonとは"}</h1>
      <p>{english
        ? "One button, one world. Each confirmed push adds one to a shared count. Anyone can play without signing in."
        : "世界でひとつの赤いボタン。押したことが確認されるたびに、世界累計が1ずつ増えます。ログインは不要です。"}</p>

      <section>
        <h2>{english ? "On this device" : "端末に残るもの"}</h2>
        <p>{english
          ? "Your browser can remember the last total you saw and your latest milestone card so you can view it again. Clear this site’s data to remove them."
          : "前回からの増加数を表示するため、最後に見た累計をブラウザに保存します。直近の記念カードもこの端末で見返せます。消すときは、このサイトのデータを削除してください。"}</p>
      </section>

      <section>
        <h2>{english ? "Privacy" : "プライバシー"}</h2>
        <p>{english
          ? "We use connection data, including IP addresses, to keep the counter running and limit automated activity."
          : "カウンターの運営と自動連打の抑制のため、IPアドレスなどの接続情報を利用します。"}</p>
        <p>{english
          ? "When enabled, Google Analytics uses cookies to help us understand page visits, button presses, shares, image saves and support link clicks."
          : "アクセス解析が有効な場合、Google アナリティクスとCookieを使って、ページの閲覧、ボタンを押した回数、共有、画像の保存、応援リンクの利用状況を集計します。"}</p>
        <p>{english
          ? "When you contact us, we use your name, email, subject and message to handle your inquiry. We use a code derived from your IP address to limit spam."
          : "お問い合わせ時のお名前、メールアドレス、件名、本文は、内容の確認や返信に使います。迷惑送信を防ぐため、IPアドレスから作った識別子を使います。"}</p>
      </section>

      <section>
        <h2>{english ? "Terms" : "ご利用について"}</h2>
        <p>{english
          ? "PapipuButton is for fun. A push may not register if the connection drops. Please tap by hand."
          : "PapipuButtonは遊びのためのサービスです。通信状況によっては押した回数が反映されない場合があります。手で押して楽しんでください。"}</p>
      </section>
      <footer>
        <Link href="/contact">{english ? "Contact" : "お問い合わせ"}</Link>
        <a href="https://4ppopcorn.com" target="_blank" rel="noopener noreferrer" lang="en">
          Project PapipupePopcorn
        </a>
      </footer>
    </main>
  );
}
