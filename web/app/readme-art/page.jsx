// The pictures the README shows, drawn here with the site's own pieces and photographed by scripts/readme-art.mjs into
// docs/readme/. GitHub shows a README's pictures as images, so what is drawn with the product's tokens, toys and faces
// has to arrive there as a photograph. The export leaves this page out.
//   /readme-art?part=head          the header, 1280 × 400, in the scheme the page is in
//   /readme-art?part=plate&toy=…    one toy on its hue's plate, 96 × 96
import { markR } from '../../../overlay/src/mark.js';
import { Toy } from '../../site/Toy.jsx';

export const metadata = { robots: { index: false } };

const MARK = markR({ h: 64, id: 'readme', leg: 'var(--rp-leg)' });
// the footer's ten, leaning a little, as the share picture has them
const TOYS = [['padding', -6], ['margin', 4], ['gap', -2], ['corner', 7], ['type', -4], ['fill', 3], ['shadow', -7], ['motion', 2], ['grid', -3], ['cursor', 6]];

const CSS = `
.art { position: fixed; z-index: 100; inset: 0 auto auto 0; overflow: hidden; background: var(--pl-bg-surface); color: var(--pl-text-primary); }
.art.head { width: 1280px; height: 400px; }
.art .name { position: absolute; left: 72px; top: 64px; display: flex; align-items: center; gap: 18px; font: var(--pl-round-w2, 700) 64px/1 var(--pl-round); letter-spacing: -.02em; }
.art .line { position: absolute; left: 74px; top: 158px; margin: 0; font: var(--pl-round-w2, 700) 34px/1.1 var(--pl-round); color: var(--pl-ink-2); }
.art .ground { position: absolute; left: 0; right: 0; bottom: 0; height: 96px; border-radius: 40px 40px 0 0; background: var(--pl-lilac-face); }
.art .toys { position: absolute; right: 72px; bottom: 62px; display: flex; gap: 12px; align-items: flex-end; }
.art .toy-block { display: block; width: 76px; height: 76px; }
.art .toy-block .piece-body, .art .toy-block .piece-top { border-radius: 24px; }
.art .url { position: absolute; left: 74px; bottom: 34px; font: var(--pl-round-w2, 700) 24px/1 var(--pl-round); color: var(--pl-lilac-ink); }
.art.plate { width: 96px; height: 96px; background: transparent; }
.art.plate .face { display: grid; place-items: center; width: 96px; height: 96px; border-radius: 28px; background: var(--hf); }
.art.plate [data-hue="pink"] { --hf: var(--pl-pink-face); } .art.plate [data-hue="sky"] { --hf: var(--pl-sky-face); }
.art.plate [data-hue="mint"] { --hf: var(--pl-mint-face); } .art.plate [data-hue="lilac"] { --hf: var(--pl-lilac-face); }
.art.plate [data-hue="butter"] { --hf: var(--pl-butter-face); } .art.plate [data-hue="coral"] { --hf: var(--pl-coral-face); }
`;

export default async function ReadmeArt({ searchParams }) {
  // the static export can't read a query and drops this page (scripts/export.mjs): it is drawn with its defaults there
  const { part = 'head', toy = 'corner', hue = 'pink' } = process.env.SITE_EXPORT === '1' ? {} : await searchParams;
  if (part === 'plate') {
    return (
      <div className="art plate">
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <span className="face" data-hue={hue}><Toy name={toy} size={56} /></span>
      </div>
    );
  }
  return (
    <div className="art head">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="name"><i className="toy mark" style={{ width: 54, height: 64 }} dangerouslySetInnerHTML={{ __html: MARK }} />React Plumber</div>
      <p className="line">a design engineer on every screen.</p>
      <div className="ground" />
      <div className="toys">
        {TOYS.map(([name, lean]) => (
          <span key={name} className="toy-block" style={{ rotate: `${lean}deg` }}>
            <span className="piece-body"><span className="piece-top"><Toy name={name} size={42} /></span></span>
          </span>
        ))}
      </div>
      <span className="url">react-plumber.com</span>
    </div>
  );
}
