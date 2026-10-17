"use client";

import { RotateCw } from "lucide-react";
import { Button, EmptyState } from "@/components/ui";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <EmptyState
      icon={RotateCw}
      title="This page didn't load"
      description="Your data is safe. Try again, and if it keeps happening, restart the app."
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
