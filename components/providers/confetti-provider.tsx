"use client";

import dynamic from "next/dynamic";
import { useConfettiStore } from "@/hooks/use-confetti-store";
import { prefersReducedMotion } from "@/lib/motion/in-view";

// react-confetti weighs ~30 KiB and only fires after a successful donation, so
// load it lazily on first open instead of pulling it into the homepage bundle.
const ReactConfetti = dynamic(() => import("react-confetti"), { ssr: false });

const BRAND_COLORS = ["#025EB8", "#3E9BF4", "#BEDBFD", "#FA5D17", "#FEC8AA"];

export const ConfettiProvider = () => {
  const confetti = useConfettiStore();
  // A thank-you, not a jackpot: the association's own colours, and none of it
  // for a donor whose device asks for less motion.
  if (!confetti.isOpen || prefersReducedMotion()) return null;
  return (
    <ReactConfetti
      className=" pointer-events-none z-[100]"
      numberOfPieces={180}
      gravity={0.14}
      colors={BRAND_COLORS}
      recycle={false}
      onConfettiComplete={() => {
        confetti.onClose();
      }}
    />
  );
};
