// Keep just the decoded sample between presses. Each play gets its own timeline.
type Voice = { source: AudioBufferSourceNode; gain: GainNode };
type Press = Pick<PointerEvent, "pointerId" | "isPrimary" | "button" | "pointerType">;
type Click = Pick<MouseEvent, "detail"> & { pointerId?: number };

export function createButtonSound(media: HTMLAudioElement) {
  let context: AudioContext | undefined;
  let buffer: AudioBuffer | undefined;
  let voice: Voice | undefined;
  let sounded: number | null = null;
  let disposed = false;
  let restoreMode = false;
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;

  // Decode without opening a live output or taking over other audio on page load.
  async function prepare() {
    try {
      const data = media.src.split(",")[1];
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      const decoder = new OfflineAudioContext(2, 1, 48000);
      const sample = await decoder.decodeAudioData(bytes.buffer);
      if (!disposed) buffer = sample;
    } catch { /* The preloaded media element still works without Web Audio. */ }
  }
  void prepare();

  function openOutput(canResume: boolean) {
    if (!buffer) return;
    try {
      // Keep the same media channel as the original <audio> on iOS.
      if (session?.type === "auto") {
        session.type = "playback";
        restoreMode = true;
      }
    } catch { /* Optional browser support. */ }
    try {
      context ??= new AudioContext({ latencyHint: "interactive" });
      if (canResume && context.state !== "running") void context.resume().catch(() => {});
    } catch { /* Keep the current gesture available to media.play(). */ }
  }

  function playBuffer() {
    if (!buffer || context?.state !== "running") return false;
    try {
      const source = context.createBufferSource();
      source.buffer = buffer;
      const gain = context.createGain();
      gain.gain.value = 0.9; // Leave headroom for the previous tail.
      source.connect(gain);
      gain.connect(context.destination);
      const now = context.currentTime;
      if (voice) {
        // Fade the previous tail in 3 ms. Never queue a new tap behind it.
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
        voice.gain.gain.linearRampToValueAtTime(0, now + 0.003);
        voice.source.stop(now + 0.003);
      }
      if (!media.paused) media.pause();
      source.onended = () => {
        if (voice?.source === source) voice = undefined;
        source.disconnect();
        gain.disconnect();
      };
      source.start();
      voice = { source, gain };
      return true;
    } catch { return false; }
  }

  function reset() {
    sounded = null;
    media.pause();
    voice?.source.stop();
    voice = undefined;
    try {
      if (restoreMode && session?.type === "playback") session.type = "auto";
    } catch { /* The browser controls session availability. */ }
    restoreMode = false;
  }

  return {
    press(event: Press) {
      if (disposed || !event.isPrimary || event.button !== 0) return;
      // A first touch may only unlock audio on release. Never queue locked audio.
      openOutput(event.pointerType === "mouse");
      sounded = playBuffer() ? event.pointerId : null;
    },
    cancel(pointerId: number) {
      if (sounded === pointerId) sounded = null;
    },
    click(event: Click) {
      if (disposed) return;
      // Safari can deliver a plain MouseEvent for a touch. Keyboard clicks have
      // detail 0 and must still play if a pointer is being held.
      if (sounded !== null && (event.detail > 0 || event.pointerId === sounded)) {
        sounded = null;
        return;
      }
      openOutput(true);
      if (playBuffer()) return;
      // First activation, keyboard, unsupported codecs or an interrupted context.
      // Use the click itself, never a delayed resume() callback.
      try {
        if (media.currentTime > 0) media.currentTime = 0;
        void media.play().catch(() => {});
      } catch { /* A missing audio device must not block the counter. */ }
    },
    hide() {
      reset();
      if (context?.state === "running") void context.suspend().catch(() => {});
    },
    dispose() {
      disposed = true;
      reset();
      buffer = undefined;
      if (context) void context.close().catch(() => {});
    },
  };
}
