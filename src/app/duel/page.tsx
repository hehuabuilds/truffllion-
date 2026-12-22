import type { Metadata } from "next";
import DuelGame from "@/components/DuelGame";

export const metadata: Metadata = {
  title: "Friend Duel · Truffillion",
  description: "Dig against a friend: same prompts, rarer answers dig deeper, shared answers split.",
};

export default function DuelPage() {
  return (
    <main>
      <DuelGame />
    </main>
  );
}
