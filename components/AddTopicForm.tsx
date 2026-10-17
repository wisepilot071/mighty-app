"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button, Field, Input } from "./ui";
import { useToast } from "./Toast";

export function AddTopicForm({ subjectId }: { subjectId: string }) {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
  const [, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Name the topic, e.g. “Profitability ratios”.");
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/subjects/${subjectId}/topics`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim() }) });
      if (!res.ok) throw new Error();
      toast.success("Topic added", name.trim());
      startTransition(() => {
        setName("");
        router.refresh();
      });
    } catch {
      toast.error("Couldn't add the topic", "Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex items-start gap-2">
      <Field label="Add a topic" htmlFor={`${uid}-topic`} error={error} className="flex-1">
        <Input id={`${uid}-topic`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Profitability ratios" aria-invalid={!!error} autoComplete="off" />
      </Field>
      <Button type="submit" loading={saving} className="mt-[1.625rem]">
        {!saving && <Plus size={15} aria-hidden />}Add
      </Button>
    </form>
  );
}
