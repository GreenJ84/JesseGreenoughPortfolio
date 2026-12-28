import type { Metadata } from 'next';
import portrait from './portrait.json';

const configuredSite = process.env.PORTFOLIO_SITE_URL?.trim();
const defaultSite = 'https://jesse-greenough-portfolio.vercel.app';
function siteOrigin(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.origin !== value || url.username || url.password) throw new Error('PORTFOLIO_SITE_URL must be a bare HTTPS origin');
  return url.origin;
}
export const APP_URL = siteOrigin(configuredSite || defaultSite);

const PORTRAIT = portrait.url;

export const OPEN_GRAPH = {
  images: [
    {
      url: PORTRAIT,
      width: 800,
      height: 600,
    },
  ],
  locale: 'en_US',
  type: 'website',
}

export const TWITTER_SHARE = {
  card: 'summary_large_image',
  creator: '@GoodGreens84',
  images: {
    url: PORTRAIT,
    alt: 'Jesse Greenough',
  },
}

// One canonical host and URL shape for every public page and share preview.
export function portfolioMetadata(path: string, title: string, description: string): Metadata {
  const url = `${APP_URL}${path}`;
  return {
    metadataBase: new URL(APP_URL),
    title,
    description,
    alternates: { canonical: url },
    openGraph: { ...OPEN_GRAPH, title, description, url, siteName: 'Jesse Greenough' },
    twitter: { ...TWITTER_SHARE, title, description },
  };
}
