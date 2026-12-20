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
  return <PapipuApp config={configuration()} />;
}
