"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Trash2 } from "lucide-react";
import { Avatar } from "./Avatar";
import { Button, Card } from "./ui";
import { useToast } from "./Toast";

/** Center-crops to a square and shrinks to 256px so the stored photo stays tiny. */
async function toSquareDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function ProfilePhoto({ slug, name, avatar }: { slug: string; name: string; avatar: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function save(dataUrl: string | null) {
    setBusy(true);
    try {
      const res = await fetch("/api/profile/avatar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dataUrl }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(dataUrl ? "Profile photo updated" : "Back to the default avatar");
      startTransition(() => router.refresh());
    } catch (err) {
      toast.error("Couldn't update the photo", err instanceof Error && err.message ? err.message : "Try a different image.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("That isn't an image", "Choose a JPG, PNG or WebP photo.");
    try {
      await save(await toSquareDataUrl(file));
    } catch {
      toast.error("Couldn't read that image", "Try a different photo.");
    }
  }

  return (
    <Card padding="lg" className="flex items-center gap-4">
      <Avatar slug={slug} name={name} avatar={avatar} size={72} className="ring-4 ring-[#ffe14d]/70" />
      <div className="min-w-0 flex-1">
        <h2 className="text-h2">{name}&apos;s profile photo</h2>
        <p className="mt-0.5 text-small text-fg-2">Shown on your dashboard and in your account menu. Saved with your private StudyNest account; remove it any time.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => fileRef.current?.click()} loading={busy}>{!busy && <Camera size={14} aria-hidden />}Change photo</Button>
          {avatar && <Button size="sm" variant="ghost" onClick={() => save(null)} disabled={busy}><Trash2 size={14} aria-hidden />Use default</Button>}
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={onPick} aria-label="Choose a profile photo" />
      </div>
    </Card>
  );
}
