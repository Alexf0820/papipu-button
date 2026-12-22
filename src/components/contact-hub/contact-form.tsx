"use client";

import { type FormEvent, useRef, useState } from "react";
import styles from "./contact.module.css";

type Status = "idle" | "success" | "error" | "limited" | "too-long";
type Props = { english: boolean; ready: boolean; preview: boolean };

export function ContactForm({ english, ready, preview }: Props) {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const disabled = !ready || preview || pending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (disabled || submitting.current || !form.reportValidity()) return;
    const data = new FormData(form);
    const body = JSON.stringify({
      name: data.get("name"), email: data.get("email"), subject: data.get("subject"),
      message: data.get("message"), honeypot: data.get("website"),
    });
    if (new TextEncoder().encode(body).byteLength > 16_384) {
      setStatus("too-long");
      return;
    }

    submitting.current = true;
    setPending(true);
    setStatus("idle");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status === 429) { setStatus("limited"); return; }
      if (response.status !== 201 || (await response.json())?.ok !== true) {
        throw new Error("Unable to confirm delivery");
      }
      form.reset();
      setStatus("success");
    } catch {
      setStatus("error");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  const required = english ? "Required" : "必須";
  return (
    <form className={styles.form} method="post" action="/api/contact"
      onSubmit={handleSubmit} aria-busy={pending}>
      {preview ? (
        <p className={styles.banner} role="status">
          {english ? "Preview only. This form cannot send messages." : "プレビューのため、お問い合わせは送信できません。"}
        </p>
      ) : !ready && (
        <p className={styles.banner} role="status">
          このフォームにはJavaScriptが必要です。入力できない場合は、JavaScriptを有効にして再読み込みしてください。
          <br /><span lang="en">If the form stays disabled, enable JavaScript and reload.</span>
        </p>
      )}
      <fieldset disabled={disabled}>
        <div className={styles.field}>
          <label htmlFor="contact-name">{english ? "Name" : "お名前"} <span>{required}</span></label>
          <input id="contact-name" name="name" autoComplete="name" required maxLength={120} />
        </div>
        <div className={styles.field}>
          <label htmlFor="contact-email">{english ? "Email" : "メールアドレス"} <span>{required}</span></label>
          <input id="contact-email" name="email" type="email" autoComplete="email" required maxLength={254} />
        </div>
        <div className={styles.field}>
          <label htmlFor="contact-subject">{english ? "Subject" : "件名"} <span>{required}</span></label>
          <input id="contact-subject" name="subject" required maxLength={200} />
        </div>
        <div className={styles.field}>
          <label htmlFor="contact-message">{english ? "Message" : "お問い合わせ内容"} <span>{required}</span></label>
          <textarea id="contact-message" name="message" required maxLength={10_000} rows={7} />
        </div>
        <aside className={styles.note} aria-labelledby="reply-note-title">
          <strong id="reply-note-title">{english ? "Before you send" : "送信する前に"}</strong>
          <p>{english
            ? "We use your name, email, subject and message to review and respond to your inquiry. We may not be able to reply to every message."
            : "お名前、メールアドレス、件名、本文は、お問い合わせの確認と返信に使います。内容によっては個別に返信できない場合があります。"}</p>
          <p>{english
            ? "We use a code derived from your IP address to limit spam."
            : "迷惑送信を防ぐため、IPアドレスから作った識別子を使います。"}</p>
        </aside>
        <div className={styles.honeypot} aria-hidden="true">
          <label htmlFor="contact-website">Website</label>
          <input id="contact-website" name="website" tabIndex={-1} autoComplete="off" maxLength={200} />
        </div>
        {status === "success" && <p className={styles.feedback} role="status">
          {english ? "Your inquiry has been sent." : "お問い合わせを送信しました。"}
        </p>}
        {status === "error" && <p className={`${styles.feedback} ${styles.error}`} role="alert">
          {english ? "We couldn’t confirm delivery. Please try again later." : "送信を確認できませんでした。時間をおいてもう一度お試しください。"}
        </p>}
        {status === "limited" && <p className={`${styles.feedback} ${styles.error}`} role="alert">
          {english ? "Too many messages. Please try again later." : "送信回数が多いため、しばらくお待ちください。"}
        </p>}
        {status === "too-long" && <p className={`${styles.feedback} ${styles.error}`} role="alert">
          {english ? "Please shorten your message and try again." : "本文を短くして、もう一度お試しください。"}
        </p>}
        <button className={styles.submit} type="submit" disabled={disabled}>
          {pending ? (english ? "Sending…" : "送信中…") : (english ? "Send inquiry" : "お問い合わせを送信する")}
        </button>
      </fieldset>
    </form>
  );
}
