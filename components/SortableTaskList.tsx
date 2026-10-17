"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { TaskRow, type TaskRowData } from "./TaskRow";
import { useToast } from "./Toast";

function SortableItem({ task }: { task: TaskRowData }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "relative z-10 opacity-60" : undefined}
    >
      <div className="flex items-start gap-1">
        <button
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${task.title}. Press space, then use arrow keys.`}
          title="Drag to reorder"
          className="mt-3 flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-sunken hover:text-fg active:cursor-grabbing"
        >
          <GripVertical size={16} aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <TaskRow task={task} />
        </div>
      </div>
    </div>
  );
}

export function SortableTaskList({ tasks, date }: { tasks: TaskRowData[]; date: string }) {
  const [items, setItems] = useState(tasks);
  const [prevTasks, setPrevTasks] = useState(tasks);
  const router = useRouter();
  const toast = useToast();
  const [, startTransition] = useTransition();

  if (tasks !== prevTasks) {
    setPrevTasks(tasks);
    setItems(tasks);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const previous = items;
    const oldIndex = items.findIndex((i) => i.id === active.id);
    const newIndex = items.findIndex((i) => i.id === over.id);
    const reordered = arrayMove(items, oldIndex, newIndex);
    setItems(reordered);
    try {
      const res = await fetch("/api/plan/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, orderedTaskIds: reordered.map((t) => t.id) }),
      });
      if (!res.ok) throw new Error();
      toast.success("Order updated", "Times were recalculated.");
    } catch {
      setItems(previous);
      toast.error("Couldn't reorder", "Your previous order was restored.");
    }
    startTransition(() => router.refresh());
  }

  if (items.length === 0) return null;

  return (
    <DndContext id="today-plan" sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-2">
          {items.map((task) => (
            <SortableItem key={task.id} task={task} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
