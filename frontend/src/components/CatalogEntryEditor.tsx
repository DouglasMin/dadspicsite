import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import type { CatalogEntry } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

/** 저장 전 편집 상태. file이 있으면 아직 업로드되지 않은 사진이다. */
export interface DraftEntry extends CatalogEntry {
  key: string;
  file?: File;
  /** 업로드 전에는 브라우저 미리보기 주소, 이후에는 imageUrl과 같다. */
  previewUrl: string;
  /** 사진에서 제목을 읽는 중 */
  isReading?: boolean;
}

interface CatalogEntryEditorProps {
  entry: DraftEntry;
  index: number;
  total: number;
  onChange: (changes: Partial<CatalogEntry>) => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
}

const FIELD_CLASS = 'border-neutral-300 bg-white font-light';

export function CatalogEntryEditor({
  entry,
  index,
  total,
  onChange,
  onMove,
  onRemove,
}: CatalogEntryEditorProps) {
  const pageLabel = `${index + 1}쪽`;

  return (
    <li className="grid gap-4 rounded-lg border border-neutral-200 bg-neutral-50 p-4 sm:grid-cols-[9rem_1fr]">
      <div>
        <img
          src={entry.previewUrl}
          alt={`${pageLabel} 미리보기`}
          className="aspect-square w-full rounded border border-neutral-200 bg-white object-contain"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-xs text-neutral-500">
            {pageLabel}
            {entry.file && ' · 업로드 대기'}
          </span>
        </div>
        <div className="mt-2 flex gap-1">
          <Button type="button" variant="outline" size="sm" disabled={index === 0} onClick={() => onMove(-1)} aria-label={`${pageLabel} 앞으로 이동`}>
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={index === total - 1} onClick={() => onMove(1)} aria-label={`${pageLabel} 뒤로 이동`}>
            <ArrowDown className="h-4 w-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onRemove} aria-label={`${pageLabel} 삭제`}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <Input
          value={entry.title}
          onChange={(e) => onChange({ title: e.target.value })}
          aria-label={`${pageLabel} 작품 제목`}
          placeholder={entry.isReading ? '사진에서 제목을 읽는 중...' : '작품 제목'}
          className={FIELD_CLASS}
        />
        <Input
          value={entry.details}
          onChange={(e) => onChange({ details: e.target.value })}
          aria-label={`${pageLabel} 작품 정보`}
          placeholder="작품 정보 (예: 2025, Acrylic on canvas, 53 × 45 cm)"
          className={FIELD_CLASS}
        />
        <Textarea
          value={entry.description}
          onChange={(e) => onChange({ description: e.target.value })}
          rows={4}
          aria-label={`${pageLabel} 작품 설명`}
          placeholder="작품 설명"
          className={FIELD_CLASS}
        />
      </div>
    </li>
  );
}
