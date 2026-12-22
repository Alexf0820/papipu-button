"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { usePageLanguage } from "@/components/contact-hub/language";
import { createCounter, format, initialState, type Card, type CounterConfig } from "@/lib/button/counter";
import { invitation, sharePush } from "@/lib/button/share";
import { createButtonSound } from "@/lib/button/sound";
import Milestone from "./Milestone";

type Moment = Card & { replay: boolean };

export default function PapipuApp({ config, soundSrc }: { config: CounterConfig; soundSrc: string }) {
  const { language, english, ready } = usePageLanguage("en");
  const ja = !english;
  const [state, setState] = useState(initialState);
  const [cards, setCards] = useState<Moment[]>([]);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const session = useRef<ReturnType<typeof createCounter> | null>(null);
  const media = useRef<HTMLAudioElement>(null);
  const sound = useRef<ReturnType<typeof createButtonSound> | null>(null);
  const flash = useRef<HTMLSpanElement>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { total, own, increase, lastCard, problem } = state;

  useEffect(() => {
    if (!media.current) return;
    const player = createButtonSound(media.current);
    sound.current = player;
    const onVisibility = () => { if (document.hidden) player.hide(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      sound.current = null;
      player.dispose();
    };
  }, [soundSrc]);

  useEffect(() => {
    const current = createCounter(config, setState, card => {
      setCards(list => [...list, { ...card, replay: false }]);
    });
    session.current = current;
    const refresh = () => { void current.refresh(); };
    const resume = (e: PageTransitionEvent) => { if (e.persisted) refresh(); };
    // Schedule after mounting. An immediately discarded React strict-mode mount does no I/O.
    const start = setTimeout(() => { setHydrated(true); refresh(); }, 0);
    window.addEventListener("online", refresh);
    window.addEventListener("pageshow", resume);
    return () => {
      current.dispose();
      clearTimeout(start);
      clearTimeout(copiedTimer.current);
      window.removeEventListener("online", refresh);
      window.removeEventListener("pageshow", resume);
      session.current = null;
    };
  }, [config]);

  function tap(event: MouseEvent<HTMLButtonElement>) {
    if (!session.current) return;
    // Only the native click commits a push, even when sound starts on pointerdown.
    sound.current?.click(event.nativeEvent);
    void session.current.push();
    setCopied(false);
    setManual("");
    if (flash.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      flash.current.animate?.([{ color: "#ff9090" }, { color: "#fff" }], { duration: 200 });
    }
    window.PapipuAnalytics?.trackMainButtonClick({});
  }

  async function share() {
    if (!own) return;
    const result = await sharePush(own, ja, config.preview, "normal");
    if (result === "copied") {
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2500);
    } else if (result === "manual") {
      const data = invitation(own, ja, config.preview);
      setManual(data.text + "\n" + data.url);
    }
  }

  const problemText = problem === "limit" ? (ja ? "少し待ってから、もう一度。" : "Give it a moment, then try again.")
    : problem === "pending" ? (ja ? "反映を確認できません" : "Couldn’t confirm that push.")
    : problem === "read" ? (ja ? "累計を取得できません" : "Can’t load the total.") : null;

  return (
    <div className="papipu-page" lang={language}>
      <header className="papipu-counter-wrap">
        <span className="papipu-counter-label" lang="en">World Total</span>
        <span id="papipu-counter" ref={flash} className="papipu-counter"
          aria-label={total ? format(total) : undefined} data-loading={!total}>
          {total?.padStart(24, "0") ?? (problem ? "—" : "•".repeat(24))}
        </span>
        <div className="papipu-update" role="status">
          {problemText ? <>{problemText}
            {problem !== "limit" && <button onClick={() => session.current?.refresh()}>{ja ? "再確認" : "Refresh"}</button>}
          </> : increase && <span className="papipu-delta">{ja
            ? `前回から世界で ＋${format(increase)}回`
            : `+${format(increase)} ${increase === "1" ? "push" : "pushes"} while you were away`}</span>}
        </div>
      </header>
      <main className="papipu-main">
        <div className="papipu-stage">
          <div className="papipu-ring">
            <button id="tap-button" type="button" aria-label="Papipu Button" disabled={!hydrated}
              className="papipu-button"
              onPointerDown={e => sound.current?.press(e)}
              onPointerCancel={e => sound.current?.cancel(e.pointerId)}
              onClick={tap} />
          </div>
          <audio ref={media} preload="auto" src={soundSrc} />
        </div>
        <div className="papipu-caption">
          <p className="papipu-tagline" lang="en">One Button.<br />One World.</p>
          <div className="papipu-actions">
            {own && <button type="button" onClick={share} id="share-push">
              <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 15V2m-5 5 5-5 5 5M6 10H4v11h16V10h-2"/>
              </svg>
              {copied ? (ja ? "コピーしました" : "Copied") : (ja ? "共有" : "Share")}
            </button>}
            {lastCard && <button type="button" id="last-card" onClick={() => setCards([{ ...lastCard, replay: true }])}>
              <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="8" r="6"/><path d="m8 13-2 9 6-3 6 3-2-9"/>
              </svg>
              {ja ? "記念カード" : "Last card"}
            </button>}
          </div>
          {manual && <textarea readOnly aria-label={ja ? "共有用テキスト" : "Share text"}
            onFocus={e => e.currentTarget.select()} value={manual} rows={3} />}
        </div>
      </main>
      <footer className="papipu-footer">
        {config.preview && <div className="papipu-preview">
          <span>Preview · {ja ? "端末内のみ" : "This device only"}</span>
          <button type="button" disabled={!total} onClick={() => session.current?.simulateReturn()}>
            {ja ? "再訪を試す ＋23" : "Try a return +23"}
          </button>
        </div>}
        <a id="papipu-support-link" className="papipu-footer-support"
          href={ja ? "https://ofuse.me/4ppopcorn" : "https://buymeacoffee.com/4ppopcorn"}
          target="_blank" rel="noopener noreferrer">{ja ? "応援する" : "Support this project"}</a>
        <nav aria-label={ja ? "このサイトについて" : "Site links"}>
          <Link className="papipu-footer-info" href="/contact">{ja ? "お問い合わせ" : "Contact"}</Link>
          <a className="papipu-footer-credit" href="https://4ppopcorn.com" target="_blank" rel="noopener noreferrer">by Project PapipupePopcorn</a>
          <Link className="papipu-footer-info" href="/info">{ja ? "概要" : "Info"}</Link>
        </nav>
      </footer>
      {ready && cards[0] && <Milestone key={cards[0].count} card={cards[0]} ja={ja} preview={config.preview}
        close={() => setCards(list => list.slice(1))} />}
    </div>
  );
}
