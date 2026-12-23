import { ExternalLink } from 'lucide-react';
import { Reveal } from '@/components/Reveal';
import type { NewsItem } from '@/lib/news';

export function NewsList({ items }: { items: NewsItem[] }) {
    return (
        <ul className="border-t border-rule">
            {items.map((news, index) => (
                <li key={news.id} className="border-b border-rule">
                    <Reveal delay={index * 60}>
                        <a
                            href={news.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="press-item group grid items-start gap-x-[var(--gutter)] gap-y-5 py-8 md:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] md:gap-x-12"
                        >
                            {news.thumbnailUrl && (
                                <div className="press-thumb aspect-[16/10]">
                                    <img
                                        src={news.thumbnailUrl}
                                        alt=""
                                        loading="lazy"
                                        decoding="async"
                                        className={`h-full w-full ${news.isPortrait ? 'object-contain' : 'object-cover'}`}
                                    />
                                </div>
                            )}

                            <div className={news.thumbnailUrl ? '' : 'md:col-span-2'}>
                                <div className="flex items-center gap-3">
                                    <span className="label-sm">{news.source}</span>
                                    <span
                                        className="h-px w-5 bg-rule"
                                        aria-hidden="true"
                                    />
                                    <time className="text-meta tabular-nums text-ink-faint">
                                        {news.date}
                                    </time>
                                </div>

                                <h3 className="font-serif text-h3 mt-4 leading-snug font-normal text-ink transition-colors duration-200 ease-out group-hover:text-ink-soft">
                                    {news.title}
                                </h3>

                                {news.description && (
                                    <p className="text-meta mt-4 leading-relaxed text-ink-soft">
                                        {news.description}
                                    </p>
                                )}

                                <span className="arrow-link text-meta mt-6">
                                    기사 읽기
                                    <ExternalLink className="size-4" />
                                </span>
                            </div>
                        </a>
                    </Reveal>
                </li>
            ))}
        </ul>
    );
}
