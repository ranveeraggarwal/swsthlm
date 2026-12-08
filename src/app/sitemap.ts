import type { MetadataRoute } from 'next';
import { getEvents } from '@/features/events/loader';
import { eventUrl } from '@/features/events/model/event';
import { SITE_URL } from '@/lib/site';

// Lists the two static pages plus upcoming event permalinks (ended events stay
// reachable for 30 days via generateStaticParams so shared links don't 404,
// but are omitted here and marked noindex so crawlers focus on live listings).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const dataUpdatedAt = process.env.NEXT_PUBLIC_DATA_UPDATED_AT
    ? new Date(process.env.NEXT_PUBLIC_DATA_UPDATED_AT)
    : new Date();

  const events = await getEvents();

  return [
    {
      url: SITE_URL,
      lastModified: dataUpdatedAt,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${SITE_URL}/about`,
      lastModified: dataUpdatedAt,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    ...events.map((event) => ({
      url: eventUrl(event),
      lastModified: dataUpdatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
  ];
}
