import type { Metadata } from "next";
import DuelGame from "@/components/DuelGame";

export const metadata: Metadata = {
  title: "Friend Duel · Truffillion",
  description: "You've been challenged: same prompts, rarer answers dig deeper, shared answers split.",
};

/** The duel id is read from the URL on the client, so this page stays a static shell. */
export default function DuelLinkPage() {
  return (
    <main>
      <DuelGame />
    </main>
  );
}
