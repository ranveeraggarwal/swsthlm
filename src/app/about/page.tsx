import React from 'react';
import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';
import { AboutContent } from '@/features/about/AboutContent';
import { breadcrumbJsonLd } from '@/features/events/jsonld';

// Metadata stays English: it serves crawlers and the browser tab, and this
// site is deliberately English-only to search engines (see docs/PROJECT.md).
export const metadata: Metadata = {
  title: 'About | Stockholm Swing',
  description:
    'One place for every Lindy Hop, Balboa, Blues, and Shag social, workshop, and jam in Stockholm.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'About | Stockholm Swing',
    description:
      'One place for every Lindy Hop, Balboa, Blues, and Shag social, workshop, and jam in Stockholm.',
    url: '/about',
    siteName: 'Stockholm Swing',
    locale: 'en',
    type: 'website',
  },
};

export default function AboutPage() {
  const breadcrumb = breadcrumbJsonLd([
    { name: 'Stockholm Swing', url: SITE_URL },
    { name: 'About', url: `${SITE_URL}/about` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: breadcrumb }}
      />
      <AboutContent />
    </>
  );
}
