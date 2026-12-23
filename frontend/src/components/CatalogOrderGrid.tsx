import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { DraftEntry } from '@/components/CatalogEntryEditor';

interface CatalogOrderGridProps {
  entries: DraftEntry[];
  disabled: boolean;
  onMove: (from: number, to: number) => void;
  onDraggingChange: (isDragging: boolean) => void;
}

/** 수록 사진을 한눈에 보며 끌어서 순서를 바꾸는 작은 사진판. */
export function CatalogOrderGrid({ entries, disabled, onMove, onDraggingChange }: CatalogOrderGridProps) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // 터치는 잠깐 눌러야 끌기가 시작돼 화면 스크롤과 섞이지 않는다
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const keys = entries.map((entry) => entry.key);

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    onDraggingChange(false);
    if (!over || active.id === over.id) return;
    onMove(keys.indexOf(String(active.id)), keys.indexOf(String(over.id)));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={() => onDraggingChange(true)}
      onDragCancel={() => onDraggingChange(false)}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={keys} strategy={rectSortingStrategy} disabled={disabled}>
        <ol className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8" aria-label="사진 순서">
          {entries.map((entry, index) => (
            <SortableThumbnail key={entry.key} entry={entry} index={index} />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function SortableThumbnail({ entry, index }: { entry: DraftEntry; index: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: entry.key,
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'relative z-10' : undefined}
    >
      <div
        {...attributes}
        {...listeners}
        // 입력칸에 커서가 남아 있으면 터치로 끌기 시작할 때 화면이 그 칸으로 튀어 오른다
        onPointerDown={(e) => e.currentTarget.focus({ preventScroll: true })}
        aria-label={`${index + 1}쪽 ${entry.title} 순서 바꾸기`}
        className={`relative cursor-grab touch-manipulation select-none overflow-hidden rounded border bg-white [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-neutral-900 active:cursor-grabbing ${
          isDragging ? 'border-neutral-900 shadow-lg' : 'border-neutral-200 hover:border-neutral-500'
        }`}
      >
        <img
          src={entry.previewUrl}
          alt=""
          draggable={false}
          className="pointer-events-none aspect-square w-full object-cover"
        />
        <span className="absolute bottom-1 left-1 rounded bg-white/90 px-1.5 text-xs text-neutral-700">
          {index + 1}
        </span>
      </div>
    </li>
  );
}
