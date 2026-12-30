import { SITE_URL } from "@/lib/site";
import { format, type Rank } from "./counter";

export function invitation(count: string, ja: boolean, preview: boolean) {
  const n = format(count);
  const message = ja ? `世界で${n}回目を押したよ。次は何番？`
    : `I got push #${n}. What number will you get?`;
  return {
    title: "PapipuButton",
    text: (preview ? (ja ? "【プレビュー】" : "[Preview] ") : "") + message + "\nOne Button. One World.",
    url: SITE_URL + "/",
  };
}

export async function sharePush(count: string, ja: boolean, preview: boolean, rank: Rank | "normal", file?: File) {
  const data = invitation(count, ja, preview);
  const payload = file ? { ...data, files: [file] } : data;
  if (navigator.share && (!navigator.canShare || navigator.canShare(payload))) {
    try {
      await navigator.share(payload);
      window.PapipuAnalytics?.trackShareClick({ rank });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
      // Some OS share targets don't accept a file and a link together.
    }
  }
  if (file) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    window.PapipuAnalytics?.trackSaveImageClick({ rank });
    return "saved";
  }
  try {
    await navigator.clipboard.writeText(data.text + "\n" + data.url);
    return "copied";
  } catch { return "manual"; }
}
