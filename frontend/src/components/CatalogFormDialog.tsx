import { useEffect, useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { CatalogCoverField, type CoverSide } from '@/components/CatalogCoverField';
import { CatalogEntryEditor, type DraftEntry } from '@/components/CatalogEntryEditor';
import { CatalogOrderGrid } from '@/components/CatalogOrderGrid';
import { api, type Catalog, type CatalogEntry } from '@/lib/api';
import { getIdToken, refreshSession } from '@/lib/auth';
import { compareFileNames } from '@/lib/compareFileNames';
import { createCaptionReader } from '@/lib/ocr/captionReader';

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

const COVER_SIDES: CoverSide[] = ['front', 'back'];
const BACK_COVER_NAME = /뒤|뒷|back/i;

type DropZone = CoverSide | 'entries';

/** 앞표지·뒤표지 칸에 놓으면 그 표지, 창의 다른 곳에 놓으면 수록 사진이 된다. */
function dropZoneOf(target: EventTarget): DropZone {
  const zone = target instanceof Element ? target.closest('[data-drop-zone]')?.getAttribute('data-drop-zone') : null;
  return COVER_SIDES.find((side) => side === zone) ?? 'entries';
}

function dropZoneClass(isActive: boolean) {
  return `space-y-3 rounded-lg border-2 border-dashed p-4 transition-colors ${
    isActive ? 'border-neutral-900 bg-white/60' : 'border-neutral-300'
  }`;
}

function toDraftCover(url = ''): DraftCover {
  return { imageUrl: url, previewUrl: url };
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
  const [covers, setCovers] = useState<Record<CoverSide, DraftCover>>({
    front: toDraftCover(catalog?.coverUrl),
    back: toDraftCover(catalog?.backCoverUrl),
  });
  const [entries, setEntries] = useState<DraftEntry[]>(() => (catalog?.entries ?? []).map(toDraftEntry));
  const [isDirty, setIsDirty] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [activeZone, setActiveZone] = useState<DropZone | null>(null);
  const isReorderingRef = useRef(false);
  const objectUrlsRef = useRef<string[]>([]);
  const [captionReader] = useState(createCaptionReader);

  useEffect(() => {
    const objectUrls = objectUrlsRef.current;
    return () => objectUrls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => () => captionReader.dispose(), [captionReader]);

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
  const readingCount = entries.filter((entry) => entry.isReading).length;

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

  /** 한 장이면 그 칸에, 두 장을 한꺼번에 넣으면 앞표지와 뒤표지에 나눠 넣는다. */
  const handleCoverSelect = (side: CoverSide, files: FileList | null) => {
    const accepted = acceptFiles(files).sort((a, b) => compareFileNames(a.name, b.name));
    if (accepted.length === 0) return;
    if (accepted.length > 2) {
      setErrorMessage('표지는 앞면과 뒷면, 두 장까지 넣을 수 있습니다.');
      return;
    }

    const toCover = (file: File): DraftCover => ({ imageUrl: '', previewUrl: createPreview(file), file });
    const [first, second] = accepted;
    if (!second) {
      setCovers((prev) => ({ ...prev, [side]: toCover(first) }));
      return;
    }
    const isFirstBack = BACK_COVER_NAME.test(first.name) && !BACK_COVER_NAME.test(second.name);
    setCovers({ front: toCover(isFirstBack ? second : first), back: toCover(isFirstBack ? first : second) });
  };

  const removeCover = (side: CoverSide) => {
    setIsDirty(true);
    setCovers((prev) => ({ ...prev, [side]: toDraftCover() }));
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
      isReading: true,
    }));
    setEntries((prev) => [...prev, ...added]);
    added.forEach(fillFromPhoto);
  };

  /** 사진에 적힌 제목과 작품 정보로 빈칸만 채운다. 직접 입력한 글은 바꾸지 않는다. */
  const fillFromPhoto = async ({ key, file }: DraftEntry) => {
    const caption = await captionReader.read(file!).catch((error) => {
      console.error('사진에서 제목을 읽지 못했습니다:', error);
      return null;
    });
    setEntries((prev) =>
      prev.map((entry) =>
        entry.key === key
          ? {
              ...entry,
              title: entry.title || (caption?.title ?? ''),
              details: entry.details || (caption?.details ?? ''),
              isReading: false,
            }
          : entry
      )
    );
  };

  const handleFileDrop = (event: DragEvent) => {
    setActiveZone(null);
    const { files } = event.dataTransfer;
    if (isSaving || files.length === 0) return;
    const zone = dropZoneOf(event.target);
    if (zone === 'entries') {
      handleEntriesSelect(files);
    } else {
      handleCoverSelect(zone, files);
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
    const pendingSides = COVER_SIDES.filter((side) => covers[side].file);
    const total = pendingEntries.length + pendingSides.length;
    const uploadedUrls = new Map<string, string>();
    const uploadedCovers = new Map<CoverSide, string>();
    let done = 0;

    const upload = async (file: File) => {
      const { imageUrl } = await api.uploadImage(file, 'catalogs');
      refreshSession(); // 업로드가 길어져도 3분 자동 로그아웃에 걸리지 않도록
      done += 1;
      setProgress(`사진 올리는 중 ${done}/${total}`);
      return imageUrl;
    };

    const coverTasks = pendingSides.map((side) => async () => {
      const imageUrl = await upload(covers[side].file!);
      uploadedCovers.set(side, imageUrl);
      setCovers((prev) => ({ ...prev, [side]: { ...prev[side], imageUrl, file: undefined } }));
    });
    const entryTasks = pendingEntries.map((entry) => async () => {
      const imageUrl = await upload(entry.file!);
      uploadedUrls.set(entry.key, imageUrl);
      updateEntry(entry.key, { imageUrl, file: undefined });
    });

    if (total > 0) setProgress(`사진 올리는 중 0/${total}`);
    await runInParallel([...coverTasks, ...entryTasks], UPLOAD_CONCURRENCY);

    return {
      coverUrl: uploadedCovers.get('front') ?? covers.front.imageUrl,
      backCoverUrl: uploadedCovers.get('back') ?? covers.back.imageUrl,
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

            <div className="grid gap-4 sm:grid-cols-2">
              <CatalogCoverField
                side="front"
                label="앞표지"
                hint="끌어다 놓아도 됩니다. 비워두면 첫 번째 수록 사진이 앞표지가 됩니다."
                previewUrl={covers.front.previewUrl}
                accept={ALLOWED_TYPES.join(',')}
                className={dropZoneClass(activeZone === 'front')}
                onSelect={(files) => handleCoverSelect('front', files)}
                onRemove={() => removeCover('front')}
              />
              <CatalogCoverField
                side="back"
                label="뒤표지"
                hint="끌어다 놓아도 됩니다. 도록의 맨 마지막 장으로 보입니다."
                previewUrl={covers.back.previewUrl}
                accept={ALLOWED_TYPES.join(',')}
                className={dropZoneClass(activeZone === 'back')}
                onSelect={(files) => handleCoverSelect('back', files)}
                onRemove={() => removeCover('back')}
              />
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
                사진에 적힌 제목과 작품 정보는 자동으로 채워집니다. 틀린 글자가 없는지 확인해주세요. 모두 비워두면 사진만 크게 보입니다.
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
            <Button type="submit" disabled={isSaving || readingCount > 0}>
              {(isSaving || readingCount > 0) && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {progress ?? (readingCount > 0 ? `제목 읽는 중 (${readingCount}장 남음)` : '도록 저장')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
