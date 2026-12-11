import { readFile, writeFile } from 'node:fs/promises';

// Animate a reveal of the supplied artwork; the pixels, proportions and finish
// come from the original transparent PNG, rather than a redrawn brand symbol.
const asset = new URL('../public/logos/', import.meta.url);
const artwork = (await readFile(new URL('arlotech-mark.png', asset))).toString('base64');
const outer = 'M222 595 L222 426 Q222 388 256 366 L591 154 Q626 130 659 153 L990 367 Q1024 388 1024 426 L1024 860 Q1024 899 990 919 L658 1125 Q625 1147 591 1125 L253 918 Q222 900 222 860 L222 595';
const inner = 'M222 595 L591 825 Q626 850 658 825 L1024 595';
const reveal = (path, values, times) => `<path d="${path}" pathLength="1" fill="none" stroke="white" stroke-width="210" stroke-linecap="butt" stroke-linejoin="round" stroke-dasharray="1 1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" dur="14s" values="${values}" keyTimes="${times}" repeatCount="indefinite" calcMode="spline" keySplines="${times.split(';').slice(1).map(() => '.4 0 .6 1').join(';')}"/></path>`;
const head = (path, times, opacityTimes, opacity) => `<circle r="12" fill="white" filter="url(#soft-light)"><animateMotion path="${path}" dur="14s" keyPoints="0;0;1;1" keyTimes="${times}" calcMode="spline" keySplines=".4 0 .6 1;.4 0 .6 1;.4 0 .6 1" repeatCount="indefinite"/><animate attributeName="opacity" dur="14s" values="${opacity}" keyTimes="${opacityTimes}" repeatCount="indefinite"/></circle>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1280 1280">
<title>Arlotech black chrome logo — slow tracing loop</title>
<defs>
  <image id="artwork" href="data:image/png;base64,${artwork}" width="1280" height="1280"/>
  <mask id="artwork-alpha" style="mask-type:alpha"><use href="#artwork"/></mask>
  <linearGradient id="reflection"><stop stop-color="white" stop-opacity="0"/><stop offset=".5" stop-color="white" stop-opacity=".22"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
  <mask id="trace" maskUnits="userSpaceOnUse" x="0" y="0" width="1280" height="1280" style="mask-type:alpha">
    ${reveal(outer, '1;1;0;0;0;1', '0;.125;.4375;.6875;.89;1')}
    ${reveal(inner, '1;1;0;0;1;1', '0;.4375;.6875;.8125;.89;1')}
  </mask>
  <filter id="soft-light" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4"/></filter>
</defs>
<use href="#artwork" mask="url(#trace)"/>
<g mask="url(#artwork-alpha)"><rect x="-400" y="0" width="300" height="1280" fill="url(#reflection)" opacity="0">
<animate attributeName="x" values="-400;-400;1400;1400" keyTimes="0;.6875;.8125;1" dur="14s" repeatCount="indefinite"/>
<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;.6875;.7;.8;.8125;1" dur="14s" repeatCount="indefinite"/>
</rect></g>
${head(outer, '0;.125;.4375;1', '0;.1;.125;.42;.4375;1', '0;0;.85;.85;0;0')}
${head(inner, '0;.4375;.6875;1', '0;.4375;.45;.67;.6875;1', '0;0;.85;.85;0;0')}
</svg>`;
await writeFile(new URL('arlotech-mark-animated.svg', asset), svg);
console.log('Generated transparent 14-second SVG loop from the original logo.');
