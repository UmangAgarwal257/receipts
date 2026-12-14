"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { short } from "@/lib/format";
import { Button, cn, focus } from "@/components/ui";

export function Header() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center gap-4 px-5 pt-6 sm:px-8">
      <Link href="/" className={cn("display text-3xl", focus)} aria-label="Receipts home">
        Receipts
      </Link>
      <div className="ml-auto">
        <WalletButton />
      </div>
    </header>
  );
}

function WalletButton() {
  const { publicKey, connecting, disconnect, wallet } = useWallet();
  const { setVisible } = useWalletModal();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  if (connecting) return <Button loading variant="line">Connecting</Button>;
  if (!publicKey) return <Button variant="line" onClick={() => setVisible(true)}>Connect wallet</Button>;
  const addr = publicKey.toBase58();
  const item = cn("block w-full rounded-[2px] px-3 py-2.5 text-left hover:bg-highlight", focus);
  return (
    <div className="relative" ref={ref}>
      <Button variant="line" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {short(addr)}
      </Button>
      {open && (
        <div role="menu" className="slip-in paper-lift absolute right-0 z-50 mt-2 w-60 rounded-[3px] bg-paper p-1 text-ink">
          <p className="px-3 py-2 text-sm text-fade">Connected with {wallet?.adapter.name}</p>
          <Link role="menuitem" href={`/w/${addr}`} className={item} onClick={() => setOpen(false)}>My record</Link>
          <button
            role="menuitem"
            className={item}
            onClick={async () => {
              await navigator.clipboard.writeText(addr);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "Copied" : "Copy address"}
          </button>
          <button role="menuitem" className={item} onClick={() => { setOpen(false); disconnect(); }}>
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
