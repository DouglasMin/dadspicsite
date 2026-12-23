import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { NewsList } from '@/components/NewsList';
import { SectionHeading } from '@/components/SectionHeading';
import { Reveal } from '@/components/Reveal';
import { newsItems } from '@/lib/news';

const RECENT_COUNT = 3;

export function RecentNews() {
    if (newsItems.length === 0) {
        return null;
    }

    return (
        <section className="shell py-[var(--space-section)]">
            <Reveal>
                <SectionHeading index="03" kicker="Press & Media" title="최근 소식" />
                <p className="text-body mt-6 max-w-xl text-ink-soft">
                    언론에 소개된 작가의 이야기와 전시 소식을 만나보세요
                </p>
            </Reveal>

            <div className="mt-[var(--space-block)]">
                <NewsList items={newsItems.slice(0, RECENT_COUNT)} />
            </div>

            <Link to="/news" className="arrow-link text-meta mt-10">
                언론 보도 모두 보기
                <ArrowRight className="size-4" />
            </Link>
        </section>
    );
}
