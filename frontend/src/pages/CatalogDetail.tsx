import { useCallback, useEffect, useRef, useState } from 'react';
import type { TouchEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import FsLightbox from 'fslightbox-react';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { api, type Catalog, type CatalogEntry } from '@/lib/api';

const SWIPE_THRESHOLD_PX = 50;

/** 수록 작품 뒤에 뒤표지를 마지막 장으로 붙인다. */
function toPages(catalog: Catalog | null): CatalogEntry[] {
  if (!catalog) return [];
  if (!catalog.backCoverUrl) return catalog.entries;
  return [...catalog.entries, { imageUrl: catalog.backCoverUrl, title: '', details: '', description: '' }];
}

/** 0쪽은 앞표지, 1쪽부터 수록 작품, 뒤표지가 있으면 마지막 쪽. 현재 쪽은 URL(?page=)에 남아 공유할 수 있다. */
export function CatalogDetail() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [zoomToggler, setZoomToggler] = useState(false);
  const isZoomedRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .getCatalog(id)
      .then(setCatalog)
      .catch((err) => {
        console.error('도록을 불러오는데 실패했습니다:', err);
        setCatalog(null);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const pages = toPages(catalog);
  const lastPage = pages.length;
  const requestedPage = Math.trunc(Number(searchParams.get('page'))) || 0;
  const page = Math.min(Math.max(requestedPage, 0), lastPage);

  const goTo = useCallback(
    (next: number) => {
      if (next < 0 || next > lastPage) return;
      setSearchParams(next === 0 ? {} : { page: String(next) }, {
        replace: true,
        preventScrollReset: true,
      });
    },
    [lastPage, setSearchParams]
  );

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (isZoomedRef.current) return;
      if (event.key === 'ArrowRight') goTo(page + 1);
      if (event.key === 'ArrowLeft') goTo(page - 1);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [goTo, page]);

  // 다음 장을 미리 받아 넘길 때 빈 화면이 보이지 않게 한다
  const nextImageUrl = pages[page]?.imageUrl;
  useEffect(() => {
    if (nextImageUrl) new Image().src = nextImageUrl;
  }, [nextImageUrl]);

  const handleTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    // 두 손가락 확대는 넘기기로 처리하지 않는다
    touchStartRef.current =
      event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
  };

  const handleTouchEnd = (event: TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;

    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy)) return;
    goTo(dx < 0 ? page + 1 : page - 1);
  };

  if (loading) {
    return (
      <div className="shell py-32 text-center">
        <Loader2 className="mx-auto mb-5 size-8 animate-spin text-ink-faint" />
        <p className="text-meta tracking-wide text-ink-soft">도록을 불러오는 중...</p>
      </div>
    );
  }

  if (!catalog) {
    return (
      <div className="shell py-32 text-center">
        <p className="font-serif text-h2 mb-8 font-normal text-ink">도록을 찾을 수 없습니다</p>
        <BackLink />
      </div>
    );
  }

  const entry = page > 0 ? pages[page - 1] : null;
  const entryCount = catalog.entries.length;
  const labelOf = (pageNumber: number) => (pageNumber > entryCount ? '뒤표지' : `${pageNumber}쪽`);
  const position = page > 0 && page <= entryCount ? `${page} / ${entryCount}` : page === 0 ? '앞표지' : '뒤표지';

  return (
    <div className="min-h-screen bg-wall pb-[var(--space-section)]">
      <div className="shell flex items-center justify-between gap-6 pt-8">
        <BackLink />
        {entry && <p className="text-meta truncate font-serif text-ink-soft">{catalog.title}</p>}
      </div>

      <section
        className="shell mt-8"
        aria-label={`${catalog.title} 도록`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          key={page}
          className="flex items-center border border-rule-soft bg-paper p-6 duration-300 animate-in fade-in-0 motion-reduce:animate-none sm:p-10 md:min-h-[60vh] lg:p-12"
        >
          {entry ? (
            <EntrySpread entry={entry} label={labelOf(page)} onZoom={() => setZoomToggler(!zoomToggler)} />
          ) : (
            <CoverSpread catalog={catalog} hasPages={lastPage > 0} onOpen={() => goTo(1)} />
          )}
        </div>

        {lastPage > 0 && (
          <nav className="mt-6 flex items-center justify-between" aria-label="도록 넘기기">
            <PageButton label="이전" disabled={page === 0} onClick={() => goTo(page - 1)} />
            <p className="text-meta text-ink-soft tabular-nums" aria-live="polite">
              {position}
            </p>
            <PageButton
              label="다음"
              isNext
              disabled={page === lastPage}
              onClick={() => goTo(page + 1)}
            />
          </nav>
        )}
      </section>

      {lastPage > 0 && (
        <ol className="shell mt-[var(--space-block)] grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-10">
          {pages.map((item, index) => (
            <li key={`${item.imageUrl}-${index}`}>
              <button
                type="button"
                onClick={() => goTo(index + 1)}
                aria-label={`${labelOf(index + 1)} ${item.title}`.trim()}
                aria-current={page === index + 1 ? 'page' : undefined}
                className="pressable block w-full border border-transparent p-1 opacity-60 transition-opacity hover:opacity-100 aria-[current=page]:border-ink aria-[current=page]:opacity-100"
              >
                <img
                  src={item.imageUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="aspect-square w-full object-cover"
                />
              </button>
            </li>
          ))}
        </ol>
      )}

      {entry && (
        <FsLightbox
          key={entry.imageUrl}
          toggler={zoomToggler}
          sources={[entry.imageUrl]}
          type="image"
          onOpen={() => {
            isZoomedRef.current = true;
          }}
          onClose={() => {
            isZoomedRef.current = false;
          }}
        />
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/catalogs"
      className="arrow-link text-meta inline-flex shrink-0 items-center gap-2 text-ink-soft hover:text-ink"
    >
      <ArrowLeft className="size-4" />
      도록 목록으로
    </Link>
  );
}

function PageButton({
  label,
  isNext = false,
  disabled,
  onClick,
}: {
  label: string;
  isNext?: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="pressable text-meta inline-flex items-center gap-2 border border-ink px-5 py-3 text-ink hover:bg-ink hover:text-paper disabled:pointer-events-none disabled:opacity-25"
    >
      {!isNext && <ArrowLeft className="size-4" />}
      {label}
      {isNext && <ArrowRight className="size-4" />}
    </button>
  );
}

function CoverSpread({
  catalog,
  hasPages,
  onOpen,
}: {
  catalog: Catalog;
  hasPages: boolean;
  onOpen: () => void;
}) {
  const coverUrl = catalog.coverUrl || catalog.entries[0]?.imageUrl;

  return (
    <div className="grid w-full items-center gap-10 md:grid-cols-2 md:gap-16">
      {coverUrl && (
        <img
          src={coverUrl}
          alt={`${catalog.title} 앞표지`}
          className="mx-auto max-h-[52vh] w-auto max-w-full object-contain shadow-xl"
        />
      )}
      <div className={coverUrl ? '' : 'md:col-span-2'}>
        <p className="label-sm">Catalogue</p>
        <h1 className="font-serif text-h1 mt-5 font-light text-ink">{catalog.title}</h1>
        {catalog.description && (
          <p className="text-body font-serif mt-8 whitespace-pre-line text-ink-soft">
            {catalog.description}
          </p>
        )}
        {hasPages && (
          <button type="button" onClick={onOpen} className="arrow-link text-meta mt-10">
            도록 펼치기
            <ArrowRight className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}

function EntrySpread({
  entry,
  label,
  onZoom,
}: {
  entry: CatalogEntry;
  label: string;
  onZoom: () => void;
}) {
  const hasText = Boolean(entry.title || entry.details || entry.description);

  return (
    <div
      className={`grid w-full items-center gap-10 ${
        hasText ? 'md:grid-cols-[1.4fr_1fr] md:gap-16' : ''
      }`}
    >
      <button
        type="button"
        onClick={onZoom}
        className="mx-auto block cursor-zoom-in"
        aria-label={`${entry.title || label} 크게 보기`}
      >
        <img
          src={entry.imageUrl}
          alt={entry.title || `도록 ${label}`}
          className={`w-auto max-w-full object-contain ${hasText ? 'max-h-[52vh]' : 'max-h-[60vh]'}`}
        />
      </button>

      {hasText && (
        <div>
          {entry.title && (
            <h2 className="font-serif text-h2 font-normal text-ink">{entry.title}</h2>
          )}
          {entry.details && <p className="text-meta mt-3 whitespace-pre-line text-ink-faint">{entry.details}</p>}
          {entry.description && (
            <p className="text-body font-serif mt-7 whitespace-pre-line text-ink-soft">
              {entry.description}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
