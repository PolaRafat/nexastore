/**
 * NexaStore product art.
 *
 * The storefront cannot licence real product photography, and hotlinking a
 * retailer's shots is not an option, so the catalog ships its own art: vector
 * renders drawn here with one shared studio setup (same light direction, same
 * ground shadow, same palette, same scale) so the grid reads as one photo shoot.
 *
 * Run with `node scripts/generate-product-art.mjs`. Output: public/img/products.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(import.meta.dirname, '../public/img/products');
mkdirSync(OUT, { recursive: true });

const INK = '#1B1C1F';
const BLUE = '#315EF4';

const defs = `
  <defs>
    <linearGradient id="gInk" x1="0.1" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="#43464D"/>
      <stop offset="0.42" stop-color="#25272B"/>
      <stop offset="1" stop-color="#0C0D0F"/>
    </linearGradient>
    <linearGradient id="gInkFlat" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#33363C"/>
      <stop offset="1" stop-color="#16181B"/>
    </linearGradient>
    <linearGradient id="gSilver" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#F4F5F7"/>
      <stop offset="0.42" stop-color="#CFD2D8"/>
      <stop offset="1" stop-color="#9AA0A9"/>
    </linearGradient>
    <linearGradient id="gWhite" x1="0.1" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="0.55" stop-color="#F4F4F2"/>
      <stop offset="1" stop-color="#DFE0DE"/>
    </linearGradient>
    <linearGradient id="gBlue" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="#6E8DFF"/>
      <stop offset="0.5" stop-color="${BLUE}"/>
      <stop offset="1" stop-color="#1B3AC0"/>
    </linearGradient>
    <linearGradient id="gGlass" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="#31353C"/>
      <stop offset="1" stop-color="#0A0B0D"/>
    </linearGradient>
    <linearGradient id="gScreen" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#1A1D23"/>
      <stop offset="1" stop-color="#050607"/>
    </linearGradient>
    <linearGradient id="gMesh" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3A3D43"/>
      <stop offset="1" stop-color="#101215"/>
    </linearGradient>
    <radialGradient id="fShadow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#0B0C0E" stop-opacity="0.30"/>
      <stop offset="0.55" stop-color="#0B0C0E" stop-opacity="0.11"/>
      <stop offset="1" stop-color="#0B0C0E" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="fGlow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${BLUE}" stop-opacity="0.22"/>
      <stop offset="1" stop-color="${BLUE}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="pGrille" width="18" height="18" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="4" r="2.1" fill="#000000" fill-opacity="0.42"/>
      <circle cx="13" cy="13" r="2.1" fill="#000000" fill-opacity="0.42"/>
    </pattern>
    <pattern id="pBraid" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
      <rect width="26" height="26" fill="none"/>
      <path d="M0 4h26M0 12h26M0 20h26" stroke="#000000" stroke-opacity="0.35" stroke-width="5"/>
    </pattern>
  </defs>`;

const shadow = (cx = 500, cy = 812, rx = 268, ry = 46) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#fShadow)"/>`;

/* ---------------------------------------------------------------- products */

const art = {
  'nexa-buds-pro': `
    ${shadow(500, 800, 236, 40)}
    <g>
      <rect x="330" y="266" width="340" height="300" rx="94" fill="url(#gWhite)"/>
      <rect x="330" y="266" width="340" height="300" rx="94" fill="none" stroke="#000000" stroke-opacity="0.08"/>
      <path d="M330 392h340" stroke="#000000" stroke-opacity="0.10" stroke-width="3"/>
      <path d="M330 396h340" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="3"/>
      <rect x="452" y="310" width="96" height="11" rx="5" fill="#000000" fill-opacity="0.06"/>
      <circle cx="500" cy="486" r="8" fill="${BLUE}"/>
      <circle cx="500" cy="486" r="22" fill="url(#fGlow)"/>
    </g>
    <g transform="translate(452 476) rotate(-12) scale(1.18)">
      <ellipse cx="120" cy="86" rx="74" ry="68" fill="url(#gWhite)"/>
      <ellipse cx="120" cy="86" rx="74" ry="68" fill="none" stroke="#000000" stroke-opacity="0.07"/>
      <ellipse cx="98" cy="68" rx="28" ry="24" fill="#D9DBD9"/>
      <rect x="96" y="140" width="46" height="160" rx="23" fill="url(#gWhite)"/>
      <rect x="96" y="140" width="46" height="160" rx="23" fill="none" stroke="#000000" stroke-opacity="0.06"/>
      <rect x="105" y="278" width="28" height="10" rx="5" fill="#C9CCD1"/>
    </g>`,

  'nexa-buds-air': `
    ${shadow(500, 806, 210, 34)}
    <g transform="translate(228 320) rotate(-10)">
      <ellipse cx="120" cy="90" rx="66" ry="62" fill="url(#gInk)"/>
      <ellipse cx="102" cy="74" rx="24" ry="20" fill="#5A5E66" fill-opacity="0.55"/>
      <rect x="100" y="138" width="40" height="168" rx="20" fill="url(#gInkFlat)"/>
      <rect x="108" y="276" width="24" height="12" rx="6" fill="url(#gSilver)"/>
    </g>
    <g transform="translate(432 330) rotate(10)">
      <ellipse cx="120" cy="90" rx="66" ry="62" fill="url(#gInk)"/>
      <ellipse cx="102" cy="74" rx="24" ry="20" fill="#5A5E66" fill-opacity="0.55"/>
      <rect x="100" y="138" width="40" height="168" rx="20" fill="url(#gInkFlat)"/>
      <rect x="108" y="276" width="24" height="12" rx="6" fill="url(#gSilver)"/>
    </g>`,

  'nexa-studio-over-ear': `
    ${shadow(500, 826, 300, 40)}
    <path d="M292 512c0-146 76-224 208-224s208 78 208 224" fill="none" stroke="url(#gInk)" stroke-width="58" stroke-linecap="round"/>
    <path d="M300 486c4-118 68-176 200-176s196 58 200 176" fill="none" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="10" stroke-linecap="round"/>
    <rect x="238" y="466" width="120" height="256" rx="58" fill="url(#gInk)"/>
    <rect x="642" y="466" width="120" height="256" rx="58" fill="url(#gInk)"/>
    <rect x="258" y="492" width="80" height="204" rx="40" fill="#0B0C0E"/>
    <rect x="662" y="492" width="80" height="204" rx="40" fill="#0B0C0E"/>
    <path d="M298 500v188" stroke="${BLUE}" stroke-width="5" stroke-linecap="round" stroke-opacity="0.9"/>
    <path d="M702 500v188" stroke="${BLUE}" stroke-width="5" stroke-linecap="round" stroke-opacity="0.9"/>`,

  'nexa-speaker-mini': `
    ${shadow(500, 806, 206, 34)}
    <rect x="354" y="240" width="292" height="530" rx="146" fill="url(#gMesh)"/>
    <rect x="354" y="240" width="292" height="530" rx="146" fill="url(#pGrille)"/>
    <rect x="354" y="240" width="292" height="530" rx="146" fill="none" stroke="#000000" stroke-opacity="0.14"/>
    <ellipse cx="500" cy="282" rx="132" ry="32" fill="#24262A"/>
    <ellipse cx="500" cy="278" rx="132" ry="32" fill="url(#gInkFlat)"/>
    <ellipse cx="500" cy="276" rx="92" ry="21" fill="#0C0D0F"/>
    <circle cx="500" cy="276" r="7" fill="${BLUE}"/>
    <path d="M382 258c20-22 62-32 122-32" fill="none" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="10" stroke-linecap="round"/>
    <rect x="452" y="712" width="96" height="13" rx="6" fill="#000000" fill-opacity="0.2"/>`,

  'nexa-watch-s2': `
    ${shadow(500, 822, 190, 32)}
    <rect x="432" y="196" width="136" height="620" rx="68" fill="url(#gInkFlat)"/>
    <rect x="432" y="196" width="136" height="620" rx="68" fill="none" stroke="#000000" stroke-opacity="0.10"/>
    <rect x="360" y="382" width="280" height="248" rx="70" fill="url(#gSilver)"/>
    <rect x="360" y="382" width="280" height="248" rx="70" fill="none" stroke="#000000" stroke-opacity="0.10"/>
    <rect x="382" y="404" width="236" height="204" rx="54" fill="url(#gScreen)"/>
    <circle cx="500" cy="506" r="62" fill="none" stroke="#FFFFFF" stroke-opacity="0.10" stroke-width="14"/>
    <path d="M500 444a62 62 0 0 1 54 94" fill="none" stroke="${BLUE}" stroke-width="14" stroke-linecap="round"/>
    <rect x="466" y="492" width="68" height="12" rx="6" fill="#FFFFFF" fill-opacity="0.85"/>
    <rect x="452" y="518" width="96" height="8" rx="4" fill="#FFFFFF" fill-opacity="0.35"/>
    <rect x="640" y="470" width="18" height="52" rx="9" fill="url(#gSilver)"/>`,

  'nexa-band-3': `
    ${shadow(500, 820, 150, 26)}
    <rect x="448" y="216" width="104" height="580" rx="52" fill="url(#gInkFlat)"/>
    <rect x="448" y="216" width="104" height="580" rx="52" fill="none" stroke="#000000" stroke-opacity="0.10"/>
    <rect x="434" y="404" width="132" height="204" rx="60" fill="url(#gSilver)"/>
    <rect x="446" y="416" width="108" height="180" rx="52" fill="url(#gScreen)"/>
    <path d="M500 448v40" stroke="${BLUE}" stroke-width="10" stroke-linecap="round"/>
    <path d="M470 508h60" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="8" stroke-linecap="round"/>
    <path d="M478 534h44" stroke="#FFFFFF" stroke-opacity="0.25" stroke-width="8" stroke-linecap="round"/>`,

  'nexa-power-20k': `
    ${shadow(500, 800, 246, 38)}
    <rect x="338" y="286" width="324" height="446" rx="52" fill="url(#gInkFlat)"/>
    <rect x="338" y="286" width="324" height="446" rx="52" fill="none" stroke="#000000" stroke-opacity="0.16"/>
    <path d="M370 306h260" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="10" stroke-linecap="round"/>
    <g fill="${BLUE}">
      <circle cx="410" cy="440" r="7"/><circle cx="448" cy="440" r="7"/>
      <circle cx="486" cy="440" r="7"/><circle cx="524" cy="440" r="7"/>
    </g>
    <circle cx="562" cy="440" r="7" fill="#FFFFFF" fill-opacity="0.18"/>
    <rect x="410" y="480" width="180" height="8" rx="4" fill="#FFFFFF" fill-opacity="0.10"/>
    <rect x="404" y="648" width="88" height="20" rx="10" fill="#0A0B0D"/>
    <rect x="512" y="648" width="88" height="20" rx="10" fill="#0A0B0D"/>
    <text x="500" y="404" text-anchor="middle" font-family="Inter, sans-serif" font-size="42" font-weight="600" fill="#FFFFFF" fill-opacity="0.62">20K</text>`,

  'nexa-gan-65': `
    ${shadow(500, 796, 210, 32)}
    <rect x="404" y="300" width="42" height="90" rx="14" fill="url(#gSilver)"/>
    <rect x="554" y="300" width="42" height="90" rx="14" fill="url(#gSilver)"/>
    <rect x="342" y="356" width="316" height="330" rx="72" fill="url(#gWhite)"/>
    <rect x="342" y="356" width="316" height="330" rx="72" fill="none" stroke="#000000" stroke-opacity="0.08"/>
    <path d="M370 372h260" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="12" stroke-linecap="round"/>
    <rect x="404" y="566" width="70" height="18" rx="9" fill="#15171A"/>
    <rect x="492" y="566" width="70" height="18" rx="9" fill="#15171A"/>
    <rect x="580" y="566" width="34" height="18" rx="9" fill="#15171A"/>
    <text x="500" y="512" text-anchor="middle" font-family="Inter, sans-serif" font-size="54" font-weight="600" fill="${INK}" fill-opacity="0.72">65W</text>
    <circle cx="500" cy="546" r="4" fill="${BLUE}"/>`,

  'nexa-charge-pad': `
    ${shadow(500, 806, 264, 40)}
    <g transform="rotate(6 580 480)">
      <rect x="470" y="286" width="220" height="352" rx="30" fill="url(#gInkFlat)"/>
      <rect x="492" y="312" width="176" height="300" rx="18" fill="#0A0B0D"/>
      <rect x="510" y="336" width="140" height="10" rx="5" fill="#FFFFFF" fill-opacity="0.10"/>
      <rect x="510" y="360" width="96" height="10" rx="5" fill="#FFFFFF" fill-opacity="0.07"/>
    </g>
    <path d="M292 636c0-42 34-68 88-68h240c54 0 88 26 88 68v22c0 42-34 68-88 68H380c-54 0-88-26-88-68z" fill="url(#gSilver)"/>
    <path d="M292 636c0-42 34-68 88-68h240c54 0 88 26 88 68v22c0 42-34 68-88 68H380c-54 0-88-26-88-68z" fill="none" stroke="#000000" stroke-opacity="0.10"/>
    <ellipse cx="404" cy="646" rx="96" ry="52" fill="#FFFFFF" fill-opacity="0.30"/>
    <ellipse cx="404" cy="642" rx="74" ry="40" fill="url(#gWhite)"/>
    <ellipse cx="404" cy="640" rx="50" ry="26" fill="none" stroke="${BLUE}" stroke-width="5" stroke-opacity="0.8"/>
    <circle cx="404" cy="640" r="7" fill="${BLUE}"/>
    <rect x="596" y="654" width="60" height="12" rx="6" fill="#000000" fill-opacity="0.14"/>`,

  'nexa-cable-usbc': `
    ${shadow(500, 700, 250, 40)}
    <g fill="none">
      <ellipse cx="480" cy="540" rx="206" ry="128" stroke="#2A2D33" stroke-width="30"/>
      <ellipse cx="480" cy="540" rx="206" ry="128" stroke="url(#pBraid)" stroke-width="30"/>
      <ellipse cx="480" cy="540" rx="146" ry="92" stroke="#2A2D33" stroke-width="30"/>
      <ellipse cx="480" cy="540" rx="146" ry="92" stroke="url(#pBraid)" stroke-width="30"/>
      <ellipse cx="480" cy="540" rx="88" ry="58" stroke="#2A2D33" stroke-width="30"/>
      <ellipse cx="480" cy="540" rx="88" ry="58" stroke="url(#pBraid)" stroke-width="30"/>
      <path d="M686 540h58" stroke="#2A2D33" stroke-width="30" stroke-linecap="round"/>
    </g>
    <g transform="translate(744 540) rotate(90)">
      <rect x="-30" y="-6" width="60" height="92" rx="16" fill="url(#gSilver)"/>
      <rect x="-20" y="6" width="40" height="34" rx="10" fill="#15171A"/>
    </g>
    <path d="M330 470a150 118 0 0 1 150-56" fill="none" stroke="#FFFFFF" stroke-opacity="0.10" stroke-width="8" stroke-linecap="round"/>`,

  'nexa-hub-7': `
    ${shadow(500, 792, 236, 34)}
    <path d="M300 470c-70 0-96 34-96 78" fill="none" stroke="#2A2D33" stroke-width="26" stroke-linecap="round"/>
    <rect x="196" y="546" width="46" height="52" rx="14" fill="url(#gSilver)"/>
    <rect x="306" y="404" width="404" height="150" rx="46" fill="url(#gSilver)"/>
    <rect x="306" y="404" width="404" height="150" rx="46" fill="none" stroke="#000000" stroke-opacity="0.10"/>
    <path d="M336 420h344" stroke="#FFFFFF" stroke-opacity="0.85" stroke-width="10" stroke-linecap="round"/>
    <g fill="#15171A">
      <rect x="352" y="500" width="62" height="22" rx="11"/>
      <rect x="432" y="500" width="62" height="22" rx="11"/>
      <rect x="512" y="500" width="46" height="22" rx="11"/>
      <rect x="576" y="500" width="46" height="22" rx="11"/>
    </g>
    <rect x="642" y="500" width="34" height="22" rx="11" fill="${BLUE}" fill-opacity="0.9"/>`,

  'nexa-grip-ring': `
    ${shadow(500, 786, 190, 30)}
    <circle cx="500" cy="500" r="196" fill="url(#gSilver)"/>
    <circle cx="500" cy="500" r="196" fill="none" stroke="#000000" stroke-opacity="0.10"/>
    <circle cx="500" cy="500" r="150" fill="#FFFFFF"/>
    <circle cx="500" cy="500" r="150" fill="none" stroke="#000000" stroke-opacity="0.08"/>
    <circle cx="500" cy="500" r="108" fill="none" stroke="${BLUE}" stroke-width="12"/>
    <circle cx="500" cy="500" r="62" fill="url(#gWhite)"/>
    <circle cx="500" cy="500" r="62" fill="none" stroke="#000000" stroke-opacity="0.08"/>
    <path d="M368 388a170 170 0 0 1 120-58" fill="none" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="10" stroke-linecap="round"/>`,

  'nexa-cam-indoor': `
    ${shadow(500, 800, 176, 30)}
    <rect x="430" y="600" width="140" height="76" rx="30" fill="url(#gSilver)"/>
    <rect x="386" y="326" width="228" height="300" rx="104" fill="url(#gWhite)"/>
    <rect x="386" y="326" width="228" height="300" rx="104" fill="none" stroke="#000000" stroke-opacity="0.08"/>
    <circle cx="500" cy="470" r="88" fill="url(#gGlass)"/>
    <circle cx="500" cy="470" r="88" fill="none" stroke="#000000" stroke-opacity="0.18"/>
    <circle cx="500" cy="470" r="58" fill="#050607"/>
    <circle cx="478" cy="448" r="20" fill="#FFFFFF" fill-opacity="0.30"/>
    <circle cx="500" cy="380" r="7" fill="${BLUE}"/>
    <path d="M420 360c18-18 44-28 80-30" fill="none" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="10" stroke-linecap="round"/>`,

  'nexa-plug-mini': `
    ${shadow(500, 790, 176, 28)}
    <rect x="344" y="344" width="312" height="312" rx="76" fill="url(#gWhite)"/>
    <rect x="344" y="344" width="312" height="312" rx="76" fill="none" stroke="#000000" stroke-opacity="0.08"/>
    <circle cx="500" cy="500" r="104" fill="#F2F2EF"/>
    <circle cx="500" cy="500" r="104" fill="none" stroke="#000000" stroke-opacity="0.07"/>
    <circle cx="462" cy="476" r="13" fill="#15171A"/>
    <circle cx="538" cy="476" r="13" fill="#15171A"/>
    <rect x="486" y="524" width="28" height="16" rx="8" fill="#15171A"/>
    <circle cx="500" cy="608" r="7" fill="${BLUE}"/>
    <path d="M376 372h248" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="12" stroke-linecap="round"/>`,
};

/* ------------------------------------------------------------------ output */

function wrap(inner) {
  const framed = `<g transform="translate(500 512) scale(1.16) translate(-500 -512)">${inner}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000" role="img">
  ${defs}
  ${framed}
</svg>
`;
}

let written = 0;
for (const [slug, inner] of Object.entries(art)) {
  writeFileSync(path.join(OUT, `${slug}.svg`), wrap(inner));
  // A second "angle": the same studio set, framed tighter and turned slightly.
  const detail = `<g transform="translate(500 520) rotate(-8) scale(1.26) translate(-500 -520)">${inner}</g>`;
  writeFileSync(path.join(OUT, `${slug}-detail.svg`), wrap(detail));
  written += 2;
}
console.log(`wrote ${written} files to ${OUT}`);
