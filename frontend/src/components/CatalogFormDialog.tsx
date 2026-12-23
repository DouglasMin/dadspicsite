import { useEffect, useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { CatalogEntryEditor, type DraftEntry } from '@/components/CatalogEntryEditor';
import { CatalogOrderGrid } from '@/components/CatalogOrderGrid';
import { api, type Catalog, type CatalogEntry } from '@/lib/api';
import { getIdToken, refreshSession } from '@/lib/auth';
import { compareFileNames } from '@/lib/compareFileNames';

// 백엔드 upload 핸들러의 제한과 같아야 한다
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_FILE_BYTES = 10 * 1024 * 1024;

// 브라우저는 한 서버에 동시에 6개까지만 연결하므로 그 안에서 정한다
const UPLOAD_CONCURRENCY = 5;

const LABEL_CLASS = 'text-xs font-light tracking-wide text-neutral-500';
const FIELD_CLASS = 'border-neutral-300 bg-white font-light';

interface CatalogFormDialogProps {
  /** null이면 새 도록 */
  catalog: Catalog | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

interface DraftCover {
  imageUrl: string;
  previewUrl: string;
  file?: File;
}

type DropZone = 'cover' | 'entries';

/** 표지 영역에 놓으면 표지, 창의 다른 곳에 놓으면 수록 사진이 된다. */
function dropZoneOf(target: EventTarget): DropZone {
  return target instanceof Element && target.closest('[data-drop-zone="cover"]') ? 'cover' : 'entries';
}

function dropZoneClass(isActive: boolean) {
  return `space-y-3 rounded-lg border-2 border-dashed p-4 transition-colors ${
    isActive ? 'border-neutral-900 bg-white/60' : 'border-neutral-300'
  }`;
}

function toDraftEntry(entry: CatalogEntry): DraftEntry {
  return { ...entry, key: crypto.randomUUID(), previewUrl: entry.imageUrl };
}

/** 최대 limit개씩 동시에 실행한다. 모두 시도한 뒤 실패가 있으면 첫 오류를 던진다. */
async function runInParallel(tasks: (() => Promise<void>)[], limit: number) {
  const queue = [...tasks];
  const errors: unknown[] = [];

  const worker = async () => {
    for (let task = queue.shift(); task; task = queue.shift()) {
      try {
        await task();
      } catch (error) {
        errors.push(error);
      }
    }
  };

  await Promise.all(Array.from({ length: limit }, worker));
  if (errors.length > 0) throw errors[0];
}

export function CatalogFormDialog({ catalog, onClose, onSaved }: CatalogFormDialogProps) {
  const [title, setTitle] = useState(catalog?.title ?? '');
  const [description, setDescription] = useState(catalog?.description ?? '');
  const [cover, setCover] = useState<DraftCover>({
    imageUrl: catalog?.coverUrl ?? '',
    previewUrl: catalog?.coverUrl ?? '',
  });
  const [entries, setEntries] = useState<DraftEntry[]>(() => (catalog?.entries ?? []).map(toDraftEntry));
  const [isDirty, setIsDirty] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [activeZone, setActiveZone] = useState<DropZone | null>(null);
  const isReorderingRef = useRef(false);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const objectUrls = objectUrlsRef.current;
    return () => objectUrls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  // 파일을 창 밖에 잘못 놓았을 때 브라우저가 그 사진을 열어 입력 내용이 사라지는 것을 막는다
  useEffect(() => {
    const preventOpen = (event: globalThis.DragEvent) => event.preventDefault();
    window.addEventListener('dragover', preventOpen);
    window.addEventListener('drop', preventOpen);
    return () => {
      window.removeEventListener('dragover', preventOpen);
      window.removeEventListener('drop', preventOpen);
    };
  }, []);

  const isSaving = progress !== null;

  const createPreview = (file: File) => {
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    return url;
  };

  /** 올릴 수 있는 파일만 돌려주고, 나머지는 이유를 알려준다. */
  const acceptFiles = (files: FileList | null): File[] => {
    const all = Array.from(files ?? []);
    const accepted = all.filter((file) => ALLOWED_TYPES.includes(file.type) && file.size <= MAX_FILE_BYTES);
    const rejected = all.filter((file) => !accepted.includes(file));
    setErrorMessage(
      rejected.length > 0
        ? `JPG·PNG·GIF·WebP, 10MB 이하 사진만 올릴 수 있습니다. 제외된 파일: ${rejected.map((file) => file.name).join(', ')}`
        : ''
    );
    if (accepted.length > 0) setIsDirty(true);
    return accepted;
  };

  const handleCoverSelect = (files: FileList | null) => {
    const [file] = acceptFiles(files);
    if (file) setCover({ imageUrl: '', previewUrl: createPreview(file), file });
  };

  const handleEntriesSelect = (files: FileList | null) => {
    const sorted = acceptFiles(files).sort((a, b) => compareFileNames(a.name, b.name));
    const added = sorted.map((file): DraftEntry => ({
      key: crypto.randomUUID(),
      imageUrl: '',
      title: '',
      details: '',
      description: '',
      file,
      previewUrl: createPreview(file),
    }));
    setEntries((prev) => [...prev, ...added]);
  };

  const handleFileDrop = (event: DragEvent) => {
    setActiveZone(null);
    const { files } = event.dataTransfer;
    if (isSaving || files.length === 0) return;
    if (dropZoneOf(event.target) === 'cover') {
      handleCoverSelect(files);
    } else {
      handleEntriesSelect(files);
    }
  };

  const updateEntry = (key: string, changes: Partial<DraftEntry>) => {
    setIsDirty(true);
    setEntries((prev) => prev.map((entry) => (entry.key === key ? { ...entry, ...changes } : entry)));
  };

  const moveEntry = (from: number, to: number) => {
    setIsDirty(true);
    setEntries((prev) => arrayMove(prev, from, to));
  };

  const removeEntry = (key: string) => {
    setIsDirty(true);
    setEntries((prev) => prev.filter((entry) => entry.key !== key));
  };

  const handleClose = () => {
    if (isSaving) return;
    if (isDirty && !confirm('저장하지 않은 내용이 사라집니다. 닫으시겠습니까?')) return;
    onClose();
  };

  // 여러 장을 동시에 올리고 성공한 사진은 바로 상태에 반영한다.
  // 일부가 실패해도 나머지는 끝까지 올라가며, 다시 저장하면 실패한 사진만 올린다.
  const uploadPending = async () => {
    const pendingEntries = entries.filter((entry) => entry.file);
    const total = pendingEntries.length + (cover.file ? 1 : 0);
    const uploadedUrls = new Map<string, string>();
    let coverUrl = cover.imageUrl;
    let done = 0;

    const upload = async (file: File) => {
      const { imageUrl } = await api.uploadImage(file, 'catalogs');
      refreshSession(); // 업로드가 길어져도 3분 자동 로그아웃에 걸리지 않도록
      done += 1;
      setProgress(`사진 올리는 중 ${done}/${total}`);
      return imageUrl;
    };

    const tasks = pendingEntries.map((entry) => async () => {
      const imageUrl = await upload(entry.file!);
      uploadedUrls.set(entry.key, imageUrl);
      updateEntry(entry.key, { imageUrl, file: undefined });
    });
    if (cover.file) {
      const coverFile = cover.file;
      tasks.unshift(async () => {
        coverUrl = await upload(coverFile);
        setCover((prev) => ({ ...prev, imageUrl: coverUrl, file: undefined }));
      });
    }

    if (total > 0) setProgress(`사진 올리는 중 0/${total}`);
    await runInParallel(tasks, UPLOAD_CONCURRENCY);

    return {
      coverUrl,
      entries: entries.map(({ key, imageUrl, title, details, description }): CatalogEntry => ({
        imageUrl: uploadedUrls.get(key) ?? imageUrl,
        title,
        details,
        description,
      })),
    };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setProgress('저장 중...');

    try {
      const token = await getIdToken();
      if (!token) throw new Error('로그인이 만료되었습니다');
      api.setToken(token);

      const images = await uploadPending();
      setProgress('저장 중...');
      const input = { title, description, ...images };
      if (catalog) {
        await api.updateCatalog(catalog.id, input);
      } else {
        await api.createCatalog(input);
      }
      await onSaved();
    } catch (error) {
      console.error('도록 저장 실패:', error);
      setErrorMessage('저장하지 못했습니다. 입력한 내용은 그대로 있으니 다시 저장해주세요.');
      setProgress(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && handleClose()}>
      <DialogContent
        className="max-w-4xl max-h-[90vh] overflow-y-auto"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          // 키보드로 순서를 바꾸는 중의 Esc는 창 닫기가 아니라 이동 취소다
          if (isReorderingRef.current) e.preventDefault();
        }}
        onDragOver={(e) => {
          const hasFiles = !isSaving && e.dataTransfer.types.includes('Files');
          setActiveZone(hasFiles ? dropZoneOf(e.target) : null);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setActiveZone(null);
        }}
        onDrop={handleFileDrop}
      >
        <DialogHeader>
          <DialogTitle>{catalog ? '도록 수정' : '새 도록 추가'}</DialogTitle>
          <DialogDescription>
            도록에 올린 사진과 글은 갤러리 작품과 따로 저장됩니다.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <fieldset disabled={isSaving} className="min-w-0 space-y-8">
            <div className="space-y-3">
              <Label htmlFor="catalog-title" className={LABEL_CLASS}>도록 제목 *</Label>
              <Input
                id="catalog-title"
                value={title}
                onChange={(e) => { setTitle(e.target.value); setIsDirty(true); }}
                required
                pattern=".*\S.*"
                title="제목을 입력해주세요"
                className={FIELD_CLASS}
              />
            </div>

            <div className="space-y-3">
              <Label htmlFor="catalog-description" className={LABEL_CLASS}>소개글 (작가의 말, 평론 등)</Label>
              <Textarea
                id="catalog-description"
                value={description}
                onChange={(e) => { setDescription(e.target.value); setIsDirty(true); }}
                rows={5}
                className={FIELD_CLASS}
              />
            </div>

            <div data-drop-zone="cover" className={dropZoneClass(activeZone === 'cover')}>
              <Label htmlFor="catalog-cover" className={LABEL_CLASS}>표지 사진</Label>
              <Input
                id="catalog-cover"
                type="file"
                accept={ALLOWED_TYPES.join(',')}
                onChange={(e) => { handleCoverSelect(e.target.files); e.target.value = ''; }}
                className={FIELD_CLASS}
              />
              <p className="text-xs text-neutral-500">사진을 고르거나 이 칸에 끌어다 놓으세요. 비워두면 첫 번째 수록 사진이 표지가 됩니다.</p>
              {cover.previewUrl && (
                <div className="flex items-end gap-3">
                  <img src={cover.previewUrl} alt="표지 미리보기" className="h-32 w-24 rounded border border-neutral-200 object-cover" />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => { setCover({ imageUrl: '', previewUrl: '' }); setIsDirty(true); }}
                  >
                    표지 빼기
                  </Button>
                </div>
              )}
            </div>

            <div className={dropZoneClass(activeZone === 'entries')}>
              <Label htmlFor="catalog-entries" className={LABEL_CLASS}>수록 사진 ({entries.length}점)</Label>
              <Input
                id="catalog-entries"
                type="file"
                accept={ALLOWED_TYPES.join(',')}
                multiple
                onChange={(e) => { handleEntriesSelect(e.target.files); e.target.value = ''; }}
                className={FIELD_CLASS}
              />
              <p className="text-xs text-neutral-500">
                여러 장을 한 번에 고르거나 이 칸에 끌어다 놓으세요. 파일 이름의 한글 → 알파벳 → 숫자 순으로 나열됩니다.
                <br />
                제목·정보·설명은 비워두면 사진만 크게 보입니다.
              </p>
              {entries.length > 1 && (
                <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50 p-4">
                  <p className="text-xs text-neutral-500">사진을 끌어서 순서를 바꾸세요. 휴대폰에서는 잠깐 누른 뒤 끌면 됩니다.</p>
                  <CatalogOrderGrid
                    entries={entries}
                    disabled={isSaving}
                    onMove={moveEntry}
                    onDraggingChange={(isDragging) => { isReorderingRef.current = isDragging; }}
                  />
                </div>
              )}
              {entries.length > 0 && (
                <ol className="space-y-4">
                  {entries.map((entry, index) => (
                    <CatalogEntryEditor
                      key={entry.key}
                      entry={entry}
                      index={index}
                      total={entries.length}
                      onChange={(changes) => updateEntry(entry.key, changes)}
                      onMove={(offset) => moveEntry(index, index + offset)}
                      onRemove={() => removeEntry(entry.key)}
                    />
                  ))}
                </ol>
              )}
            </div>
          </fieldset>

          <DialogFooter className="sticky -bottom-6 mt-8 items-center gap-3 border-t border-neutral-200 bg-background py-4">
            {errorMessage && (
              <p role="alert" className="flex-1 text-sm text-destructive">{errorMessage}</p>
            )}
            <Button type="button" variant="outline" disabled={isSaving} onClick={handleClose}>취소</Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {progress ?? '도록 저장'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
