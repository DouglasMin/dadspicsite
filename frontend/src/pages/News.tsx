import { NewsList } from '@/components/NewsList';
import { PageMasthead } from '@/components/SectionHeading';
import { newsItems } from '@/lib/news';

export function News() {
  return (
    <div className="min-h-screen bg-wall pb-[var(--space-section)]">
      <PageMasthead
        title="Press"
        aside={
          <div>
            <p className="font-serif text-h2 leading-none text-ink">{newsItems.length}</p>
            <p className="label-sm mt-2">{newsItems.length === 1 ? 'Article' : 'Articles'}</p>
          </div>
        }
      >
        언론에 소개된 민유홍 작가의 이야기입니다.
        <br />
        기사를 누르면 언론사 페이지로 이동합니다.
      </PageMasthead>

      <div className="shell">
        <NewsList items={newsItems} />
      </div>
    </div>
  );
}
