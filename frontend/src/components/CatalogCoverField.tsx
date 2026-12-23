import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type CoverSide = 'front' | 'back';

interface CatalogCoverFieldProps {
  side: CoverSide;
  label: string;
  hint: string;
  previewUrl: string;
  accept: string;
  className: string;
  onSelect: (files: FileList | null) => void;
  onRemove: () => void;
}

/** 앞표지 또는 뒤표지 한 칸. 칸 전체가 끌어다 놓는 자리다. */
export function CatalogCoverField({
  side,
  label,
  hint,
  previewUrl,
  accept,
  className,
  onSelect,
  onRemove,
}: CatalogCoverFieldProps) {
  const inputId = `catalog-cover-${side}`;

  return (
    <div data-drop-zone={side} className={className}>
      <Label htmlFor={inputId} className="text-xs font-light tracking-wide text-neutral-500">{label}</Label>
      <Input
        id={inputId}
        type="file"
        accept={accept}
        multiple
        onChange={(e) => { onSelect(e.target.files); e.target.value = ''; }}
        className="border-neutral-300 bg-white font-light"
      />
      <p className="text-xs text-neutral-500">{hint}</p>
      {previewUrl && (
        <div className="flex items-end gap-3">
          <img src={previewUrl} alt={`${label} 미리보기`} className="h-32 w-24 rounded border border-neutral-200 object-cover" />
          <Button type="button" variant="outline" size="sm" onClick={onRemove}>
            {label} 빼기
          </Button>
        </div>
      )}
    </div>
  );
}
