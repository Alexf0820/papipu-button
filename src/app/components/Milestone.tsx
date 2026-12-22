"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { renderCard, RANKS } from "@/lib/button/artwork";
import { type Card } from "@/lib/button/counter";
import { sharePush } from "@/lib/button/share";

type Props = { card: Card & { replay: boolean }; ja: boolean; preview: boolean; close: () => void };

export default function Milestone({ card, ja, preview, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [seconds, setSeconds] = useState(30);
  const [file, setFile] = useState<File>();
  const [shareable, setShareable] = useState(false);
  const [error, setError] = useState(false);
  const [paused, setPaused] = useState(card.replay);
  const { count, rank } = card;
  const theme = RANKS[rank];

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    let active = true;
    async function prepare() {
      try {
        const blob = await renderCard(rank, count, preview) as Blob;
        if (!active) return;
        const image = new File([blob], `papipu-${rank}-${count}.png`, { type: "image/png" });
        setFile(image);
        setShareable(!!navigator.share && !!navigator.canShare?.({ files: [image] }));
      } catch { if (active) setError(true); }
    }
    void prepare();
    return () => { active = false; el.close(); };
  }, [rank, count, preview]);

  useEffect(() => {
    if (paused) return;
    const deadline = Date.now() + 30000;
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [paused]);

  useEffect(() => { if (!paused && seconds === 0) close(); }, [paused, seconds, close]);

  async function save() {
    setPaused(true);
    try { await sharePush(count, ja, preview, rank, file); }
    catch { setError(true); }
  }
  const label = !file && !error ? (ja ? "画像を準備中…" : "Preparing image…")
    : shareable || !file ? (ja ? "共有する" : "Share") : (ja ? "画像を保存" : "Save image");

  return (
    <dialog id="papipu-milestone" className={`papipu-milestone ${theme.className}`} ref={dialog}
      onCancel={event => { event.preventDefault(); close(); }} aria-labelledby="milestone-title">
      <div className="papipu-milestone-bg" aria-hidden="true"/>
      {!card.replay && theme.flash && <div className="papipu-milestone-flash papipu-milestone-flash-active" aria-hidden="true"/>}
      <div className="papipu-milestone-confetti" aria-hidden="true">
        {Array.from({length: theme.confetti}, (_, i) => (
          <span className={`papipu-milestone-confetti-piece papipu-milestone-confetti-${i % 3}`} key={i}
            style={{
              "--x": (i * 37.79 % 100) + "%", "--size": 7 + (i * 13 % 9) + "px",
              "--delay": (i * 0.31 % 3.5) + "s", "--duration": 5 + (i * 3 % 4) + "s",
              "--drift": (i * 31 % 180 - 90) + "px", "--rotate": i * 43 % 360 + "deg",
              "--sway": 0.5 + (i * 13 % 9) / 10, "--color": theme.palette[i % theme.palette.length],
            } as CSSProperties} />
        ))}
      </div>
      <div className="papipu-milestone-inner">
        <div className="papipu-milestone-card" lang="en">
          <h2 id="milestone-title" className="papipu-milestone-title papipu-milestone-title-enter">
            <span aria-hidden="true">{theme.medal}</span>{theme.title}
          </h2>
          {theme.messages.map(t => <p key={t} className="papipu-milestone-message">{t}</p>)}
          <p className="papipu-milestone-counter">{count.padStart(24, "0")}</p>
          <p className="papipu-milestone-tagline">One Button.<br />One World.{rank === "world-record" && <><br />One History.</>}</p>
          {preview && <small>PREVIEW</small>}
        </div>
        <div className="papipu-milestone-actions">
          <button id="papipu-milestone-save" className="papipu-milestone-btn papipu-milestone-btn-secondary"
            disabled={!file && !error} onClick={save}>{label}</button>
          <button id="papipu-milestone-continue" className="papipu-milestone-btn" onClick={close}>
            {ja ? "ボタンに戻る" : "Continue"}
          </button>
          <p className="papipu-milestone-countdown">{!paused && (ja ? `あと${seconds}秒で閉じます` : `Closes in ${seconds}s`)}</p>
        </div>
      </div>
    </dialog>
  );
}
