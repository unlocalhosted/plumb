import './globals.css';
import { Bricolage_Grotesque, Instrument_Sans } from 'next/font/google';
import { Bar } from '../site/Bar.jsx';
import { Foot } from '../site/Foot.jsx';
import { rootTokens } from '../site/tokens.js';
import { SOFT_CSS } from '../../overlay/src/soft.js';
import { TOY_DEFS } from '../../overlay/src/toys.js';
import { PlumbOverlay } from '@unlocalhosted/react-plumber/next/overlay';

// The site's two faces: Bricolage Grotesque for what a toy has printed on it (titles, names, buttons), Instrument
// Sans for sentences. The overlay itself never fetches a font (it runs inside other people's apps), so its tokens
// name the system's faces; the site ships its own and puts them first in the same two tokens (globals.css).
const round = Bricolage_Grotesque({ subsets: ['latin'], axes: ['opsz'], variable: '--font-round', display: 'swap' });
const body = Instrument_Sans({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

// what a shared link shows: the picture drawn at app/share (scripts/share.mjs photographs it) and the launch film
const SHARE = { url: '/share.png', width: 1200, height: 630, alt: 'React Plumber: a design engineer on every screen. Ten toys stand on a lilac ground.' };
export const metadata = {
  metadataBase: new URL('https://react-plumber.com'),
  title: { default: 'React Plumber: a design engineer on every screen', template: '%s · React Plumber' },
  description: 'React Plumber finds where your running app drifts away from its own design system, and writes the fix into your JSX. Like a design engineer on every screen.',
  // './' is the page's own address, so each page names itself to search engines
  alternates: { canonical: './' },
  openGraph: { type: 'website', siteName: 'React Plumber', images: [SHARE], videos: [{ url: 'https://react-plumber.com/media/launch.mp4', type: 'video/mp4', width: 1280, height: 720 }] },
  twitter: { card: 'summary_large_image', images: [SHARE] },
};

export default async function Layout({ children }) {
  // the site is drawn with the product's own tokens: the overlay's token file, put on this page's root
  const tokens = await rootTokens();
  return (
    <html lang="en" data-scheme="light" className={`${round.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        {/* the saved scheme, before the first paint: read after, every dark visit flashed light */}
        <script dangerouslySetInnerHTML={{ __html: "try{var s=localStorage.getItem('plumber:scheme');if(s==='dark'||s==='light')document.documentElement.setAttribute('data-scheme',s)}catch(e){}" }} />
        <style dangerouslySetInnerHTML={{ __html: tokens + SOFT_CSS }} />
        {/* Footfall counts visits, errors and speed on the published site: no cookies, no address, nothing anyone types. The key is public. */}
        {process.env.SITE_EXPORT === '1' && <script async src="https://footfall.unlocalhosted.com/ff.js" data-ff-key="ff_2611670f5a959e84f11069c4" />}
      </head>
      <body>
        {/* the patterns two toys use (padding's hatch, the checker of see-through), once for the page */}
        <div dangerouslySetInnerHTML={{ __html: TOY_DEFS }} />
        <Bar />
        {children}
        <Foot />
        {/* React Plumber on its own site, in development (renders nothing in production) */}
        <PlumbOverlay />
      </body>
    </html>
  );
}
