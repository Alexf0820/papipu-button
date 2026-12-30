import { readFileSync } from "node:fs";
import { join } from "node:path";
import PapipuApp from "./components/PapipuApp";
import type { CounterConfig } from "@/lib/button/counter";

function configuration(): CounterConfig {
  // Local and Preview builds cannot point the button at the production counter.
  if (process.env.VERCEL_ENV !== "production") return { preview: true };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "") ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  let publicKey = anonKey.startsWith("sb_publishable_");
  if (!publicKey) {
    try {
      const payload = JSON.parse(Buffer.from(anonKey.split(".")[1], "base64url").toString());
      publicKey = payload.role === "anon";
    } catch { /* Missing configuration must not expose a private key. */ }
  }
  const ok = publicKey && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url);
  return { preview: false, url: ok ? url : "", anonKey: ok ? anonKey : "" };
}

export default function Home() {
  // Inline this 3 KB sample at build time so even the first tap needs no audio request.
  const pop = readFileSync(join(process.cwd(), "public/sounds/button-pop.m4a"));
  return <PapipuApp config={configuration()} soundSrc={`data:audio/mp4;base64,${pop.toString("base64")}`} />;
}
