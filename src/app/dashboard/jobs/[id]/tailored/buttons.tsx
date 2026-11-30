"use client";

import { useState } from "react";

const btn = "rounded-md border border-current/20 px-3 py-1.5 text-sm hover:bg-current/10";

export function PrintButton() {
  return (
    <button type="button" className={btn} onClick={() => window.print()}>
      Print / Save as PDF
    </button>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={btn}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? "Copied" : "Copy text"}
    </button>
  );
}
