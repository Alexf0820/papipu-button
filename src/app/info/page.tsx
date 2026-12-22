import type { Metadata } from "next";

import { SITE_NAME } from "@/lib/site";
import { InfoContent } from "./info-content";

export const metadata: Metadata = {
  title: `Info · ${SITE_NAME}`,
  description: "About, privacy, terms, and contact for PapipuButton.",
};

export default function InfoPage() {
  return <InfoContent />;
}
