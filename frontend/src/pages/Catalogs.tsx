import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Loader2 } from 'lucide-react';
import { api, type Catalog } from '@/lib/api';
import { PageMasthead } from '@/components/SectionHeading';
import { Reveal } from '@/components/Reveal';

export function Catalogs() {
  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    api
      .getCatalogs()
      .then((data) => {
        setCatalogs([...data].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        setStatus('ready');
      })
      .catch((err) => {
        console.error('도록을 불러오는데 실패했습니다:', err);
        setStatus('error');
      });
  }, []);

  if (status === 'loading') {
    return (
      <div className="shell py-32 text-center">
        <Loader2 className="mx-auto mb-5 size-8 animate-spin text-ink-faint" />
        <p className="text-meta tracking-wide text-ink-soft">도록을 불러오는 중...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-wall pb-[var(--space-section)]">
      <PageMasthead
        title="Catalogues"
        aside={
          <div>
            <p className="font-serif text-h2 leading-none text-ink">{catalogs.length}</p>
            <p className="label-sm mt-2">{catalogs.length === 1 ? 'Volume' : 'Volumes'}</p>
          </div>
        }
      >
        작품과 글을 한 권으로 엮은 도록입니다.
        <br />
        표지를 눌러 한 장씩 넘겨보세요.
      </PageMasthead>

      {catalogs.length === 0 ? (
        <div className="shell py-32 text-center">
          <p className="font-serif text-h2 font-normal text-ink">
            {status === 'error' ? '도록을 불러오지 못했습니다' : 'Coming Soon'}
          </p>
          <p className="text-meta mt-4 text-ink-soft">
            {status === 'error'
              ? '잠시 후 다시 시도해주세요'
              : '새로운 도록이 곧 공개될 예정입니다'}
          </p>
        </div>
      ) : (
        <div className="shell mt-[var(--space-block)] grid grid-cols-1 items-start gap-x-[var(--gutter)] gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
          {catalogs.map((catalog, index) => (
            <Reveal key={catalog.id} as="article" delay={(index % 3) * 60}>
              <Link to={`/catalogs/${catalog.id}`} className="art group block">
                <CatalogCover catalog={catalog} />
                <h2 className="font-serif text-lede mt-6 text-ink">{catalog.title}</h2>
                <p className="text-meta mt-1.5 text-ink-faint">{catalog.entries.length}점 수록</p>
              </Link>
            </Reveal>
          ))}
        </div>
      )}
    </div>
  );
}

function CatalogCover({ catalog }: { catalog: Catalog }) {
  const coverUrl = catalog.coverUrl || catalog.entries[0]?.imageUrl;

  return (
    <div className="art-plate aspect-[3/4] bg-wall-shade">
      {coverUrl ? (
        <img src={coverUrl} alt="" loading="lazy" decoding="async" className="art-img" />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <BookOpen className="size-10 text-ink-faint" />
        </div>
      )}
    </div>
  );
}
