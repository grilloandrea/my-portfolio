import type { ProjectCategory } from '../content/types.ts';
import { escapeHtml } from './html.ts';

/** Risolve un percorso di `public/` con la stessa base usata da Vite. */
export function resolveAssetUrl(base: string, path: string): string {
  const relativePath = path.replace(/^\/+/, '');

  if (base === './' || base === '.') {
    return `./${relativePath}`;
  }

  const trimmed = base.trim();
  const prefix = trimmed === '' || trimmed === '/' ? '/' : `/${trimmed.replace(/^\/+|\/+$/g, '')}/`;
  return `${prefix}${relativePath}`;
}

const ICON_ATTRS =
  'class="icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';

export const icons = {
  arrowRight: `<svg ${ICON_ATTRS}><path d="M4 10h11"/><path d="m11 5 5 5-5 5"/></svg>`,
  arrowDown: `<svg ${ICON_ATTRS}><path d="M10 4v11"/><path d="m5 11 5 5 5-5"/></svg>`,
  arrowUp: `<svg ${ICON_ATTRS}><path d="M10 16V5"/><path d="m5 9 5-5 5 5"/></svg>`,
  arrowUpRight: `<svg ${ICON_ATTRS}><path d="M6 14 14 6"/><path d="M7 6h7v7"/></svg>`,
  pin: `<svg ${ICON_ATTRS}><path d="M10 17s5-4.4 5-8.7A5 5 0 0 0 5 8.3C5 12.6 10 17 10 17Z"/><circle cx="10" cy="8.3" r="1.7"/></svg>`,
  mail: `<svg ${ICON_ATTRS}><rect x="3" y="5" width="14" height="10" rx="2"/><path d="m4 7 6 4.4L16 7"/></svg>`,
  code: `<svg ${ICON_ATTRS}><path d="m7 6-4 4 4 4"/><path d="m13 6 4 4-4 4"/></svg>`,
  contact: `<svg ${ICON_ATTRS}><rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="8" cy="9" r="1.6"/><path d="M5.6 13.5c.5-1.3 1.4-2 2.4-2s1.9.7 2.4 2"/><path d="M12.5 8.5h2.5M12.5 11.5h2.5"/></svg>`,
  download: `<svg ${ICON_ATTRS}><path d="M10 3.5v9"/><path d="m6.5 9 3.5 3.5L13.5 9"/><path d="M4 15.5h12"/></svg>`,
  compass: `<svg ${ICON_ATTRS}><circle cx="10" cy="10" r="7"/><path d="m12.8 7.2-1.5 4.1-4.1 1.5 1.5-4.1 4.1-1.5Z"/></svg>`,
  close: `<svg ${ICON_ATTRS}><path d="m5 5 10 10"/><path d="M15 5 5 15"/></svg>`,
  copy: `<svg ${ICON_ATTRS}><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7"/></svg>`,
  check: `<svg ${ICON_ATTRS}><path d="m4.5 10.5 3.5 3.5 7.5-8"/></svg>`,
} as const;

const SCENE_ILLUSTRATION = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <g id="atlas-cypress">
      <ellipse cx="0" cy="7" rx="21" ry="7" fill="#20302a" opacity=".13"/>
      <rect x="-4" y="-8" width="8" height="16" rx="2" fill="#7a5a3c"/>
      <path d="M0 -92 L15 -58 L21 -24 L11 0 L-11 0 L-21 -24 L-15 -58 Z" fill="#476654"/>
      <path d="M0 -92 L15 -58 L21 -24 L11 0 L0 0 Z" fill="#2f4a3d" opacity=".66"/>
      <path d="M0 -92 L-15 -58 L-9 -42 L0 -52 Z" fill="#71836a" opacity=".45"/>
    </g>
    <g id="atlas-tree">
      <ellipse cx="0" cy="6" rx="28" ry="8" fill="#20302a" opacity=".12"/>
      <rect x="-4" y="-14" width="8" height="22" rx="2" fill="#7a5a3c"/>
      <path d="M0 -66 L22 -48 L28 -24 L14 -6 L-14 -6 L-28 -24 L-22 -48 Z" fill="#71836a"/>
      <path d="M0 -66 L22 -48 L28 -24 L14 -6 L0 -6 Z" fill="#526b54"/>
      <path d="M0 -66 L-22 -48 L-12 -38 L0 -46 Z" fill="#8ea183" opacity=".8"/>
    </g>
    <g id="atlas-bush">
      <path d="M-24 0 L-14 -18 L-2 -8 L8 -22 L24 0 Z" fill="#71836a"/>
      <path d="M-24 0 L-14 -18 L-6 -10 L-12 0 Z" fill="#526b54"/>
      <path d="M8 -22 L24 0 L10 0 L4 -10 Z" fill="#89a07e"/>
    </g>
    <g id="atlas-rock">
      <path d="M-14 0 L-8 -12 L6 -15 L15 -4 L11 2 L-10 2 Z" fill="#d7c7af"/>
      <path d="M-8 -12 L6 -15 L3 -4 L-4 1 Z" fill="#efe3d1"/>
    </g>
    <g id="atlas-grass">
      <path d="M0 0 L-5 -12 M0 0 L0 -15 M0 0 L6 -11" fill="none" stroke="#71836a" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>
    </g>
    <g id="atlas-cloud">
      <path d="M-58 8 C-68 8 -72 -4 -60 -8 C-58 -22 -38 -26 -28 -16 C-18 -30 8 -28 14 -12 C28 -16 42 -4 36 8 Z" fill="#fff9ef" opacity=".84"/>
    </g>
  </defs>

  <rect width="1200" height="1000" fill="#dfe8e1"/>
  <circle cx="905" cy="252" r="112" fill="#f1d9a4"/>
  <circle cx="905" cy="252" r="86" fill="#f6e4bb" opacity=".7"/>
  <circle cx="905" cy="252" r="140" fill="none" stroke="#fff9ef" stroke-width="2" stroke-dasharray="4 10" opacity=".7"/>
  <use href="#atlas-cloud" transform="translate(172 182) scale(1.12)"/>
  <use href="#atlas-cloud" transform="translate(532 128) scale(.74)"/>
  <use href="#atlas-cloud" transform="translate(1144 142) scale(.84)"/>

  <g fill="none" stroke="#20302a" stroke-width="2.6" stroke-linecap="round" opacity=".55">
    <path d="M588 214 q9 -9 18 0 q9 -9 18 0"/>
    <path d="M646 188 q7 -7 14 0 q7 -7 14 0"/>
  </g>

  <!-- Colline e prateria -->
  <path d="M0 392 L120 334 L236 368 L372 298 L506 360 L646 314 L800 364 L934 302 L1068 346 L1200 308 V520 H0 Z" fill="#b6c9bb"/>
  <path d="M372 298 L506 360 L430 362 Z" fill="#c6d5c9" opacity=".75"/>
  <path d="M934 302 L1068 346 L980 352 Z" fill="#c6d5c9" opacity=".7"/>
  <path d="M0 438 C144 394 268 416 400 396 C540 374 650 414 786 390 C922 366 1046 400 1200 374 V620 H0 Z" fill="#9bb19e"/>
  <path d="M400 396 C540 374 650 414 786 390 C700 410 560 422 440 428 Z" fill="#aec1b2" opacity=".55"/>

  <g fill="#6f8a78" opacity=".8">
    <path d="M60 432 L72 412 L84 432 Z"/><path d="M84 432 L94 416 L104 432 Z"/><path d="M108 431 L120 411 L132 431 Z"/>
    <path d="M700 424 L712 406 L724 424 Z"/><path d="M878 420 L890 402 L902 420 Z"/><path d="M902 421 L912 407 L922 421 Z"/>
    <path d="M1010 402 L1020 388 L1030 402 Z"/><path d="M722 424 L730 412 L738 424 Z"/>
  </g>

  <path d="M0 470 C220 444 400 482 604 456 C826 428 1010 468 1200 442 V1000 H0 Z" fill="#d9dfc8"/>

  <!-- Campi -->
  <path d="M0 582 C128 546 258 554 388 524 L446 594 C318 638 170 656 0 716 Z" fill="#c9d5ba"/>
  <path d="M0 716 C170 656 318 638 446 594 L516 688 C388 754 252 858 152 1000 L0 1000 Z" fill="#ead9b6"/>
  <path d="M446 594 C522 560 606 540 690 522 L758 586 C676 634 600 668 516 688 Z" fill="#c3d0b2"/>
  <path d="M800 536 C926 508 1062 520 1200 488 V604 C1062 610 928 592 792 606 Z" fill="#e6d7be"/>
  <path d="M152 1000 C252 858 388 754 516 688 L560 744 C448 818 340 914 268 1000 Z" fill="#c5d2b5"/>
  <path d="M268 1000 C340 914 448 818 560 744 L700 786 C620 846 548 922 492 1000 Z" fill="#efe4cf"/>
  <path d="M820 790 C942 748 1068 732 1200 668 V1000 H620 C690 902 760 838 820 790 Z" fill="#c6d3b6"/>

  <g fill="none" stroke="#fff9ef" stroke-width="2" opacity=".42">
    <path d="M40 610 C150 582 290 574 410 548"/>
    <path d="M62 646 C180 612 300 606 422 576"/>
    <path d="M96 892 C186 806 300 724 440 652"/>
    <path d="M140 918 C226 834 332 760 466 692"/>
    <path d="M986 780 C1062 760 1140 742 1210 710"/>
    <path d="M1018 830 C1086 806 1152 786 1214 756"/>
  </g>
  <g fill="none" stroke="#20302a" stroke-width="1.4" opacity=".1">
    <path d="M0 486 C180 462 332 492 520 474 C720 452 880 486 1080 468"/>
    <path d="M0 512 C190 488 330 516 528 498"/>
    <path d="M560 492 C690 474 820 482 940 462"/>
  </g>

  <!-- Strada -->
  <path d="M 10 1016 C 150 942 248 850 386 824 C 518 800 566 720 690 692 C 796 668 840 626 904 580 C 982 524 1058 496 1224 464" fill="none" stroke="#b6a88f" stroke-width="58" stroke-linecap="round"/>
  <path d="M 10 1016 C 150 942 248 850 386 824 C 518 800 566 720 690 692 C 796 668 840 626 904 580 C 982 524 1058 496 1224 464" fill="none" stroke="#faf4e8" stroke-width="46" stroke-linecap="round"/>
  <path d="M 10 1016 C 150 942 248 850 386 824 C 518 800 566 720 690 692 C 796 668 840 626 904 580 C 982 524 1058 496 1224 464" fill="none" stroke="#9a8b74" stroke-width="3" stroke-linecap="round" stroke-dasharray="14 20" opacity=".62"/>

  <!-- Studio (01) -->
  <g transform="translate(200 476)">
    <ellipse cx="0" cy="6" rx="82" ry="16" fill="#20302a" opacity=".14"/>
    <rect x="-66" y="-2" width="132" height="10" rx="3" fill="#cbb99d"/>
    <rect x="-48" y="-58" width="78" height="58" fill="#f7ecd9"/>
    <path d="M30 -58 L54 -52 V0 H30 Z" fill="#e4d0b2"/>
    <path d="M-58 -56 L-34 -82 L46 -82 L64 -56 Z" fill="#c65f3d"/>
    <path d="M-34 -82 L46 -82 L54 -68 L-42 -68 Z" fill="#d97754" opacity=".72"/>
    <rect x="-60" y="-58" width="126" height="5" rx="2" fill="#9b432d"/>
    <rect x="28" y="-104" width="14" height="28" fill="#9b432d"/>
    <rect x="25" y="-108" width="20" height="6" rx="2" fill="#7c3423"/>
    <path d="M35 -114 C24 -124 46 -132 36 -146 C29 -155 47 -160 41 -172" fill="none" stroke="#fff9ef" stroke-width="5" stroke-linecap="round" opacity=".85"/>
    <path d="M-26 -76 L8 -76 L12 -62 L-30 -62 Z" fill="#bfd4cf" stroke="#2f4a3d" stroke-width="3" stroke-linejoin="round"/>
    <path d="M-9 -76 V-62" stroke="#2f4a3d" stroke-width="2"/>
    <rect x="-30" y="-38" width="22" height="22" rx="2" fill="#bfd4cf" stroke="#2f4a3d" stroke-width="3"/>
    <path d="M-19 -38 V-16" stroke="#2f4a3d" stroke-width="2"/>
    <rect x="6" y="-44" width="18" height="44" rx="2" fill="#2f4a3d"/>
    <circle cx="19" cy="-22" r="2" fill="#d9a441"/>
    <rect x="2" y="0" width="26" height="5" rx="1.5" fill="#d7c7af"/>
    <rect x="-62" y="-30" width="6" height="30" fill="#7a5a3c"/>
    <rect x="-82" y="-46" width="34" height="23" rx="2" fill="#fff9ef" stroke="#20302a" stroke-width="2"/>
    <path d="M-75 -36 h20 M-75 -30 h13" stroke="#59665f" stroke-width="2" stroke-linecap="round"/>
  </g>

  <!-- Padiglione (03) -->
  <g transform="translate(348 600)">
    <ellipse cx="0" cy="8" rx="88" ry="16" fill="#20302a" opacity=".14"/>
    <rect x="-72" y="-4" width="144" height="10" rx="3" fill="#d7c7af"/>
    <path d="M-62 -4 L-62 -50 L0 -94 L62 -50 L62 -4 Z" fill="#eaf1e9" stroke="#2f4a3d" stroke-width="4" stroke-linejoin="round"/>
    <path d="M-31 -72 V-4 M0 -94 V-4 M31 -72 V-4 M-62 -27 H62" fill="none" stroke="#2f4a3d" stroke-width="3" opacity=".72"/>
    <circle cx="-38" cy="-18" r="12" fill="#71836a"/>
    <circle cx="-22" cy="-12" r="9" fill="#526b54"/>
    <circle cx="18" cy="-20" r="14" fill="#71836a"/>
    <circle cx="36" cy="-13" r="9" fill="#89a07e"/>
    <path d="M-62 -4 H62" stroke="#9b432d" stroke-width="6"/>
    <path d="M-12 -4 V-24 C-12 -36 12 -36 12 -24 V-4 Z" fill="#2f4a3d"/>
    <path d="M0 -94 V-112" stroke="#20302a" stroke-width="3" stroke-linecap="round"/>
    <path d="M0 -112 L20 -106 L0 -100 Z" fill="#c65f3d"/>
  </g>

  <!-- Deposito (02) -->
  <g transform="translate(708 446)">
    <ellipse cx="0" cy="6" rx="84" ry="16" fill="#20302a" opacity=".14"/>
    <rect x="-68" y="-62" width="136" height="62" fill="#f2e5d0"/>
    <path d="M-74 -62 L-50 -86 L-8 -86 L8 -62 Z" fill="#2f4a3d"/>
    <path d="M4 -62 L28 -86 L68 -86 L78 -62 Z" fill="#3f5f4f"/>
    <path d="M-74 -62 L-50 -86 L-36 -86 L-56 -62 Z" fill="#476654" opacity=".65"/>
    <path d="M4 -62 L28 -86 L42 -86 L22 -62 Z" fill="#526b54" opacity=".65"/>
    <rect x="-68" y="-62" width="136" height="9" fill="#d9a441"/>
    <rect x="-47" y="-45" width="56" height="45" fill="#2f4a3d"/>
    <path d="M-47 -45 H9 M-47 -30 H9 M-19 -45 V0" fill="none" stroke="#71836a" stroke-width="2.4" opacity=".85"/>
    <rect x="23" y="-43" width="27" height="18" rx="2" fill="#bfd4cf" stroke="#20302a" stroke-width="2.4"/>
    <path d="M36.5 -43 V-25" stroke="#20302a" stroke-width="2"/>
    <rect x="-72" y="-2" width="144" height="8" rx="2" fill="#cbb99d"/>
    <rect x="38" y="-17" width="20" height="17" fill="#d9a441"/>
    <rect x="56" y="-12" width="14" height="12" fill="#c65f3d"/>
    <path d="M48 -17 V0 M48 -11 H52" fill="none" stroke="#7c5a1c" stroke-width="2"/>
  </g>

  <!-- Ingresso (00) -->
  <g transform="translate(1002 656)">
    <path d="M-4 0 C-10 -38 -18 -70 -6 -112" fill="none" stroke="#f3ead9" stroke-width="12" stroke-linecap="round"/>
    <ellipse cx="0" cy="4" rx="78" ry="14" fill="#20302a" opacity=".14"/>
    <rect x="-58" y="-72" width="22" height="76" fill="#e8d8bf"/>
    <rect x="-60" y="-78" width="26" height="8" rx="2" fill="#d7c7af"/>
    <rect x="-58" y="-72" width="8" height="76" fill="#f5ead8" opacity=".85"/>
    <rect x="36" y="-72" width="22" height="76" fill="#e8d8bf"/>
    <rect x="34" y="-78" width="26" height="8" rx="2" fill="#d7c7af"/>
    <rect x="36" y="-72" width="8" height="76" fill="#f5ead8" opacity=".85"/>
    <path d="M-64 -78 C-42 -112 42 -112 64 -78 L58 -66 C40 -94 -40 -94 -58 -66 Z" fill="#2f4a3d"/>
    <rect x="-20" y="-104" width="40" height="17" rx="3" fill="#d9a441"/>
    <path d="M-11 -95.5 H11" stroke="#20302a" stroke-width="3" stroke-linecap="round"/>
    <path d="M-36 -58 V0 M-36 -58 L-10 -50 V0 M-36 -40 H-10 M-36 -24 H-10" fill="none" stroke="#526b54" stroke-width="3" stroke-linecap="round"/>
    <path d="M36 -58 V0 M36 -58 L10 -50 V0 M36 -40 H10 M36 -24 H10" fill="none" stroke="#526b54" stroke-width="3" stroke-linecap="round"/>
    <circle cx="-47" cy="-86" r="5" fill="#f1d9a4"/>
    <circle cx="47" cy="-86" r="5" fill="#f1d9a4"/>
    <path d="M-8 4 L8 4 L18 44 L-18 44 Z" fill="#f0e6d4" opacity=".86"/>
  </g>

  <!-- Belvedere (04) -->
  <g transform="translate(1084 444)">
    <ellipse cx="0" cy="6" rx="62" ry="12" fill="#20302a" opacity=".14"/>
    <path d="M-44 4 C-38 -12 38 -12 44 4 Z" fill="#b8c9a9"/>
    <path d="M-26 -4 L-18 -92 H18 L26 -4 Z" fill="#f2e5d0"/>
    <path d="M0 -92 H18 L26 -4 H0 Z" fill="#e1ceb1"/>
    <rect x="-8" y="-68" width="12" height="18" rx="2" fill="#35564f"/>
    <rect x="-5" y="-34" width="10" height="20" rx="2" fill="#2f4a3d"/>
    <rect x="-32" y="-94" width="64" height="8" rx="2" fill="#9b432d"/>
    <path d="M-32 -102 H32 M-28 -102 V-94 M-14 -102 V-94 M0 -102 V-94 M14 -102 V-94 M28 -102 V-94" fill="none" stroke="#20302a" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M-32 -102 L0 -128 L32 -102 Z" fill="#c65f3d"/>
    <path d="M0 -128 L32 -102 L10 -102 Z" fill="#d97754" opacity=".72"/>
    <path d="M0 -128 V-146" stroke="#20302a" stroke-width="3" stroke-linecap="round"/>
    <path d="M0 -146 L20 -140 L0 -134 Z" fill="#d9a441"/>
    <rect x="34" y="-10" width="7" height="20" fill="#7a5a3c"/>
    <rect x="26" y="-26" width="28" height="18" rx="4" fill="#c65f3d"/>
    <path d="M26 -18 H54" stroke="#9b432d" stroke-width="2"/>
    <circle cx="46" cy="-20" r="2.5" fill="#f4d58d"/>
  </g>

  <!-- Macchinina terracotta -->
  <g transform="translate(792 646) rotate(-27.5)">
    <ellipse cx="0" cy="22" rx="64" ry="11" fill="#20302a" opacity=".18"/>
    <path d="M-58 4 C-56 -8 -42 -12 -28 -13 L-14 -30 C-6 -38 22 -38 32 -29 L43 -13 C55 -11 62 -4 61 8 L55 16 L-52 16 C-57 13 -59 9 -58 4 Z" fill="#c65f3d"/>
    <path d="M-55 3 C-30 0 -4 0 46 3 L60 8 L55 16 L-52 16 C-56 13 -58 8 -55 3 Z" fill="#9b432d" opacity=".36"/>
    <path d="M-15 -29 C-6 -37 20 -37 30 -29 L39 -15 L-23 -15 Z" fill="#fff9ef"/>
    <path d="M-9 -27 C-2 -32 10 -33 18 -31 L23 -17 L-17 -17 Z" fill="#35564f"/>
    <path d="M24 -30 C30 -26 33 -22 36 -17 L26 -17 Z" fill="#35564f"/>
    <rect x="-2" y="-44" width="24" height="10" rx="4" fill="#d9a441"/>
    <rect x="4" y="-47" width="12" height="4" rx="2" fill="#9b6f1d"/>
    <circle cx="-32" cy="14" r="14" fill="#20302a"/>
    <circle cx="-32" cy="14" r="6.5" fill="#f4efe5"/>
    <circle cx="-32" cy="14" r="2.4" fill="#59665f"/>
    <circle cx="34" cy="14" r="14" fill="#20302a"/>
    <circle cx="34" cy="14" r="6.5" fill="#f4efe5"/>
    <circle cx="34" cy="14" r="2.4" fill="#59665f"/>
    <rect x="56" y="2" width="9" height="7" rx="2" fill="#d7c7af"/>
    <circle cx="57" cy="-2" r="4.5" fill="#f4d58d"/>
    <rect x="-62" y="2" width="8" height="7" rx="2" fill="#d7c7af"/>
    <circle cx="-57" cy="-1" r="3.5" fill="#f3b29b"/>
    <path d="M4 -14 V8" stroke="#7a3322" stroke-width="2" opacity=".5"/>
  </g>

  <!-- Alberi, cespugli e sassi -->
  <use href="#atlas-cypress" transform="translate(54 520) scale(.72)"/>
  <use href="#atlas-cypress" transform="translate(100 500) scale(.86)"/>
  <use href="#atlas-cypress" transform="translate(298 516) scale(.76)"/>
  <use href="#atlas-cypress" transform="translate(448 616) scale(.66)"/>
  <use href="#atlas-cypress" transform="translate(602 468) scale(.72)"/>
  <use href="#atlas-cypress" transform="translate(816 464) scale(.6)"/>
  <use href="#atlas-cypress" transform="translate(928 650) scale(.86)"/>
  <use href="#atlas-cypress" transform="translate(1084 650) scale(.92)"/>
  <use href="#atlas-tree" transform="translate(330 450) scale(.58)"/>
  <use href="#atlas-tree" transform="translate(478 470) scale(.62)"/>
  <use href="#atlas-tree" transform="translate(590 512) scale(.48)"/>
  <use href="#atlas-tree" transform="translate(872 480) scale(.6)"/>
  <use href="#atlas-tree" transform="translate(892 722) scale(.62)"/>
  <use href="#atlas-tree" transform="translate(1152 708) scale(.76)"/>
  <use href="#atlas-bush" transform="translate(150 684) scale(.86)"/>
  <use href="#atlas-bush" transform="translate(278 772) scale(.92)"/>
  <use href="#atlas-bush" transform="translate(556 572) scale(.72)"/>
  <use href="#atlas-bush" transform="translate(848 762) scale(.84)"/>
  <use href="#atlas-bush" transform="translate(1142 746) scale(.9)"/>
  <use href="#atlas-rock" transform="translate(478 936) scale(1.1)"/>
  <use href="#atlas-rock" transform="translate(70 914) scale(.86)"/>
  <use href="#atlas-rock" transform="translate(1170 826) scale(.9)"/>
  <use href="#atlas-rock" transform="translate(548 546) scale(.62)"/>

  <g>
    <use href="#atlas-grass" transform="translate(74 654)"/>
    <use href="#atlas-grass" transform="translate(190 628)"/>
    <use href="#atlas-grass" transform="translate(284 614)"/>
    <use href="#atlas-grass" transform="translate(352 676)"/>
    <use href="#atlas-grass" transform="translate(430 886)"/>
    <use href="#atlas-grass" transform="translate(292 884)"/>
    <use href="#atlas-grass" transform="translate(642 596)"/>
    <use href="#atlas-grass" transform="translate(748 540)"/>
    <use href="#atlas-grass" transform="translate(866 548)"/>
    <use href="#atlas-grass" transform="translate(982 660)"/>
    <use href="#atlas-grass" transform="translate(1124 760)"/>
    <use href="#atlas-grass" transform="translate(1014 858)"/>
    <use href="#atlas-grass" transform="translate(720 862)"/>
  </g>

  <g>
    <circle cx="206" cy="650" r="4" fill="#d9a441"/><circle cx="220" cy="642" r="3" fill="#c65f3d"/>
    <circle cx="520" cy="606" r="3.5" fill="#d9a441"/><circle cx="536" cy="600" r="3" fill="#fff9ef"/>
    <circle cx="884" cy="690" r="4" fill="#c65f3d"/><circle cx="900" cy="682" r="3" fill="#d9a441"/>
    <circle cx="1098" cy="798" r="4" fill="#fff9ef"/><circle cx="1112" cy="790" r="3" fill="#c65f3d"/>
  </g>

  <!-- Segnaposto delle tappe -->
  <g font-family="'Manrope Variable', 'Manrope', sans-serif" font-size="12.5" font-weight="800" text-anchor="middle">
    <g transform="translate(1002 520)"><circle r="15" fill="#20302a"/><text y="4.4" fill="#fff9ef">00</text></g>
    <g transform="translate(262 388)"><circle r="15" fill="#20302a"/><text y="4.4" fill="#fff9ef">01</text></g>
    <g transform="translate(786 370)"><circle r="15" fill="#20302a"/><text y="4.4" fill="#fff9ef">02</text></g>
    <g transform="translate(414 512)"><circle r="15" fill="#20302a"/><text y="4.4" fill="#fff9ef">03</text></g>
    <g transform="translate(1124 302)"><circle r="15" fill="#20302a"/><text y="4.4" fill="#fff9ef">04</text></g>
  </g>

  <!-- Rosa dei venti -->
  <g transform="translate(1082 228)">
    <circle r="38" fill="#fff9ef" opacity=".9"/>
    <circle r="38" fill="none" stroke="#20302a" stroke-width="1.5" opacity=".32"/>
    <circle r="29" fill="none" stroke="#20302a" stroke-width="1" stroke-dasharray="2 6" opacity=".35"/>
    <path d="M0 -31 L7 -7 L31 0 L7 7 L0 31 L-7 7 L-31 0 L-7 -7 Z" fill="#20302a" opacity=".12"/>
    <path d="M0 -33 L6 -6 L0 0 L-6 -6 Z" fill="#c65f3d"/>
    <path d="M0 33 L6 6 L0 0 L-6 6 Z" fill="#20302a" opacity=".58"/>
    <path d="M33 0 L6 6 L0 0 L6 -6 Z" fill="#20302a" opacity=".58"/>
    <path d="M-33 0 L-6 6 L0 0 L-6 -6 Z" fill="#d9a441"/>
    <circle r="4" fill="#fff9ef" stroke="#20302a" stroke-width="1.5"/>
    <text x="0" y="-45" text-anchor="middle" font-family="'Manrope Variable', 'Manrope', sans-serif" font-size="12" font-weight="800" letter-spacing="1.5" fill="#20302a">N</text>
  </g>
</svg>
`;

export function renderSceneIllustration(): string {
  return SCENE_ILLUSTRATION;
}

interface PlateOptions {
  readonly category: ProjectCategory;
  readonly slug: string;
  readonly title: string;
  readonly body: string;
  readonly idPrefix: string;
}

function renderPlate({ category, slug, title, body, idPrefix }: PlateOptions): string {
  const titleId = `${idPrefix}-${slug}-title`;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="${titleId}" data-plate="${category}">
  <title id="${titleId}">${escapeHtml(title)} — illustrazione editoriale</title>
  ${body}
</svg>
`;
}

const PLATE_WEB_APP = `
  <rect width="640" height="420" fill="#f1dfd2"/>
  <circle cx="506" cy="112" r="92" fill="#e6b092"/>
  <circle cx="506" cy="112" r="112" fill="none" stroke="#fff9ef" stroke-width="2" stroke-dasharray="3 9" opacity=".8"/>
  <path d="M0 326 C86 282 168 300 252 328 C338 356 420 338 500 300 C560 272 608 276 640 292 V420 H0 Z" fill="#d9c5a9"/>
  <path d="M0 366 C98 326 176 350 268 374 C356 396 448 364 530 342 C578 330 616 332 640 342 V420 H0 Z" fill="#c2d0b6"/>
  <path d="M0 394 C120 366 228 384 332 400 C428 414 532 392 640 372 V420 H0 Z" fill="#fff9ef" opacity=".5"/>

  <!-- Taccuino aperto -->
  <g transform="rotate(-3 320 250)">
    <rect x="103" y="158" width="432" height="212" rx="14" fill="#20302a" opacity=".14"/>
    <path d="M118 146 L320 134 L328 350 L106 362 Z" fill="#fff9ef" stroke="#c8b697" stroke-width="3" stroke-linejoin="round"/>
    <path d="M320 134 L524 146 L534 362 L328 350 Z" fill="#fbf1df" stroke="#c8b697" stroke-width="3" stroke-linejoin="round"/>
    <path d="M320 134 L328 350" stroke="#b6a385" stroke-width="4"/>
    <g fill="none" stroke="#8b7c66" stroke-width="3">
      <circle cx="114" cy="162" r="4" fill="#f4efe5"/><circle cx="320" cy="151" r="4" fill="#f4efe5"/><circle cx="523" cy="162" r="4" fill="#f4efe5"/>
      <circle cx="111" cy="216" r="4" fill="#f4efe5"/><circle cx="323" cy="208" r="4" fill="#f4efe5"/><circle cx="526" cy="216" r="4" fill="#f4efe5"/>
      <circle cx="109" cy="282" r="4" fill="#f4efe5"/><circle cx="325" cy="274" r="4" fill="#f4efe5"/><circle cx="529" cy="282" r="4" fill="#f4efe5"/>
      <circle cx="108" cy="342" r="4" fill="#f4efe5"/><circle cx="328" cy="336" r="4" fill="#f4efe5"/><circle cx="532" cy="342" r="4" fill="#f4efe5"/>
    </g>

    <!-- Mappa sulla pagina sinistra -->
    <path d="M144 306 C184 262 222 286 252 244 C270 220 288 220 300 194" fill="none" stroke="#c65f3d" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 12"/>
    <path d="M148 318 L196 316 L176 288 Z" fill="#bfd4cf"/>
    <path d="M214 320 L272 312 L252 284 L226 292 Z" fill="#d7c7af"/>
    <path d="M282 318 L304 290 L306 320 Z" fill="#71836a"/>
    <circle cx="178" cy="262" r="17" fill="none" stroke="#20302a" stroke-width="2.4" opacity=".65"/>
    <path d="M178 250 L184 264 L178 260 L172 264 Z" fill="#c65f3d"/>
    <circle cx="290" cy="200" r="8" fill="#c65f3d"/>
    <circle cx="290" cy="200" r="3" fill="#fff9ef"/>
    <path d="M164 188 q16 -18 34 -4 q12 10 28 -2" fill="none" stroke="#71836a" stroke-width="3" stroke-linecap="round"/>

    <!-- Appunti sulla pagina destra -->
    <g stroke="#c8b697" stroke-width="3" stroke-linecap="round">
      <path d="M366 182 H486"/>
      <path d="M366 204 H464"/>
      <path d="M366 226 H486"/>
      <path d="M366 248 H438"/>
    </g>
    <rect x="366" y="274" width="72" height="44" rx="8" fill="#f1e2bf" stroke="#d9a441" stroke-width="2"/>
    <path d="M380 296 l10 10 l18 -22" fill="none" stroke="#2f4a3d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <g transform="translate(472 294) rotate(9)">
      <circle r="30" fill="none" stroke="#c65f3d" stroke-width="3" stroke-dasharray="4 5"/>
      <circle r="21" fill="none" stroke="#c65f3d" stroke-width="2"/>
      <text x="0" y="5" text-anchor="middle" font-family="'Fraunces Variable', Georgia, serif" font-size="17" font-weight="600" fill="#9b432d">AR</text>
    </g>
  </g>

  <!-- Matita e segnaposto -->
  <g transform="translate(506 312) rotate(24)">
    <rect x="-64" y="-8" width="128" height="16" rx="5" fill="#d9a441"/>
    <path d="M64 -7 L86 0 L64 7 Z" fill="#20302a"/>
    <path d="M78 -2 L86 0 L78 2 Z" fill="#fff9ef"/>
    <rect x="-64" y="-8" width="18" height="16" rx="5" fill="#c65f3d"/>
  </g>
  <g transform="translate(420 128)">
    <path d="M0 0 C-20 -24 -28 -38 -28 -52 A28 28 0 1 1 28 -52 C28 -38 20 -24 0 0 Z" fill="#20302a"/>
    <circle cx="0" cy="-52" r="11" fill="#fff9ef"/>
    <circle cx="0" cy="-52" r="4" fill="#c65f3d"/>
  </g>
  <g fill="#20302a" opacity=".25">
    <circle cx="64" cy="74" r="2.5"/><circle cx="84" cy="60" r="2"/><circle cx="582" cy="358" r="2.5"/><circle cx="598" cy="372" r="1.8"/>
  </g>
`;

const PLATE_TOOL = `
  <rect width="640" height="420" fill="#f0e1c0"/>
  <circle cx="98" cy="334" r="136" fill="#e5c98b"/>
  <circle cx="566" cy="76" r="74" fill="#fff9ef" opacity=".55"/>
  <path d="M0 0 H640 V420 H0 Z" fill="none" stroke="#d9a441" stroke-width="2" opacity=".35"/>

  <!-- Foglio editoriale -->
  <g transform="rotate(2 320 210)">
    <rect x="112" y="60" width="424" height="304" rx="16" fill="#20302a" opacity=".13"/>
    <rect x="104" y="52" width="424" height="304" rx="16" fill="#fff9ef" stroke="#c8b38a" stroke-width="3"/>
    <rect x="104" y="52" width="424" height="48" rx="16" fill="#f6ecd8"/>
    <path d="M104 100 H528" stroke="#dfd0b4" stroke-width="2"/>
    <circle cx="132" cy="76" r="5" fill="#c65f3d"/><circle cx="150" cy="76" r="5" fill="#d9a441"/><circle cx="168" cy="76" r="5" fill="#2f4a3d"/>
    <rect x="398" y="66" width="104" height="20" rx="10" fill="#20302a" opacity=".08"/>

    <!-- Righello tempi -->
    <g stroke="#20302a" stroke-width="2" opacity=".35">
      <path d="M148 118 V126 M188 118 V126 M228 118 V126 M268 118 V126 M308 118 V126 M348 118 V126 M388 118 V126 M428 118 V126 M468 118 V126 M508 118 V126"/>
      <path d="M148 134 H508" opacity=".5"/>
    </g>

    <!-- Blocchi scaletta -->
    <g>
      <rect x="136" y="154" width="22" height="22" rx="6" fill="#d9a441"/>
      <text x="147" y="169.5" text-anchor="middle" font-family="'Manrope Variable', 'Manrope', sans-serif" font-size="12" font-weight="800" fill="#20302a">1</text>
      <rect x="172" y="155" width="168" height="20" rx="6" fill="#e8d7b6"/>
      <rect x="350" y="158" width="30" height="4" rx="2" fill="#d9a441"/><rect x="350" y="166" width="22" height="4" rx="2" fill="#d9a441"/><rect x="350" y="174" width="34" height="4" rx="2" fill="#d9a441"/>
      <rect x="398" y="156" width="46" height="16" rx="4" fill="#20302a"/>
      <rect x="480" y="158" width="28" height="12" rx="6" fill="#71836a" opacity=".55"/>

      <rect x="136" y="194" width="22" height="22" rx="6" fill="#c65f3d"/>
      <text x="147" y="209.5" text-anchor="middle" font-family="'Manrope Variable', 'Manrope', sans-serif" font-size="12" font-weight="800" fill="#fff9ef">2</text>
      <g fill="#20302a" opacity=".8">
        <rect x="172" y="198" width="4" height="14" rx="2"/><rect x="180" y="194" width="4" height="22" rx="2"/><rect x="188" y="201" width="4" height="8" rx="2"/><rect x="196" y="192" width="4" height="26" rx="2"/><rect x="204" y="198" width="4" height="14" rx="2"/><rect x="212" y="202" width="4" height="6" rx="2"/><rect x="220" y="194" width="4" height="22" rx="2"/><rect x="228" y="199" width="4" height="12" rx="2"/><rect x="236" y="195" width="4" height="20" rx="2"/><rect x="244" y="201" width="4" height="8" rx="2"/><rect x="252" y="196" width="4" height="18" rx="2"/><rect x="260" y="199" width="4" height="12" rx="2"/>
      </g>
      <rect x="280" y="195" width="66" height="20" rx="6" fill="#f1e2bf" stroke="#d9a441" stroke-width="2"/>
      <text x="313" y="209" text-anchor="middle" font-family="'Manrope Variable', 'Manrope', sans-serif" font-size="10" font-weight="800" letter-spacing="1" fill="#76530f">02:14</text>
      <rect x="398" y="196" width="46" height="16" rx="4" fill="#d9a441"/>
      <rect x="480" y="198" width="28" height="12" rx="6" fill="#71836a" opacity=".55"/>

      <rect x="136" y="234" width="22" height="22" rx="6" fill="#2f4a3d"/>
      <text x="147" y="249.5" text-anchor="middle" font-family="'Manrope Variable', 'Manrope', sans-serif" font-size="12" font-weight="800" fill="#fff9ef">3</text>
      <rect x="172" y="235" width="204" height="20" rx="6" fill="#dfe6d7"/>
      <rect x="394" y="236" width="50" height="18" rx="4" fill="none" stroke="#c65f3d" stroke-width="2"/>
      <rect x="480" y="238" width="28" height="12" rx="6" fill="#71836a" opacity=".55"/>

      <rect x="136" y="274" width="22" height="22" rx="6" fill="#fff9ef" stroke="#20302a" stroke-width="2"/>
      <text x="147" y="289.5" text-anchor="middle" font-family="'Manrope Variable', 'Manrope', sans-serif" font-size="12" font-weight="800" fill="#20302a">4</text>
      <rect x="172" y="275" width="132" height="20" rx="6" fill="#e8d7b6"/>
      <rect x="322" y="276" width="58" height="18" rx="9" fill="#bfd4cf"/>
      <rect x="398" y="276" width="46" height="16" rx="4" fill="#20302a" opacity=".85"/>

      <!-- Pulsante play e note -->
      <circle cx="144" cy="326" r="14" fill="#20302a"/>
      <path d="M140 319 L151 326 L140 333 Z" fill="#fff9ef"/>
      <rect x="170" y="322" width="150" height="8" rx="4" fill="#e3d3b6"/>
      <rect x="170" y="336" width="92" height="6" rx="3" fill="#e3d3b6"/>
    </g>

    <!-- Testina di riproduzione -->
    <path d="M356 106 H372 L364 118 Z" fill="#c65f3d"/>
    <path d="M364 118 V312" stroke="#c65f3d" stroke-width="3" stroke-linecap="round"/>
    <circle cx="364" cy="312" r="5" fill="#c65f3d"/>
  </g>

  <!-- Nota flottante -->
  <g transform="translate(520 316) rotate(7)">
    <rect x="-56" y="-34" width="112" height="68" rx="10" fill="#20302a" opacity=".14"/>
    <rect x="-62" y="-40" width="112" height="68" rx="10" fill="#2f4a3d"/>
    <rect x="-46" y="-24" width="52" height="7" rx="3.5" fill="#fff9ef" opacity=".85"/>
    <rect x="-46" y="-10" width="78" height="6" rx="3" fill="#fff9ef" opacity=".45"/>
    <rect x="-46" y="2" width="64" height="6" rx="3" fill="#fff9ef" opacity=".45"/>
    <circle cx="30" cy="4" r="12" fill="#d9a441"/>
    <path d="M25 4 h10 M30 -1 v10" stroke="#20302a" stroke-width="2.4" stroke-linecap="round"/>
  </g>
  <g fill="#20302a" opacity=".24">
    <circle cx="76" cy="70" r="3"/><circle cx="92" cy="56" r="2"/><circle cx="560" cy="370" r="2.5"/><circle cx="580" cy="356" r="2"/>
  </g>
`;

const PLATE_APP = `
  <rect width="640" height="420" fill="#dfe7d7"/>
  <circle cx="108" cy="104" r="112" fill="#c6d5be"/>
  <circle cx="536" cy="330" r="150" fill="#cfdbc6" opacity=".65"/>
  <g fill="#20302a" opacity=".12">
    <circle cx="52" cy="32" r="2.2"/><circle cx="84" cy="32" r="2.2"/><circle cx="116" cy="32" r="2.2"/><circle cx="148" cy="32" r="2.2"/><circle cx="180" cy="32" r="2.2"/>
    <circle cx="52" cy="62" r="2.2"/><circle cx="84" cy="62" r="2.2"/><circle cx="116" cy="62" r="2.2"/><circle cx="148" cy="62" r="2.2"/><circle cx="180" cy="62" r="2.2"/>
    <circle cx="470" cy="30" r="2.2"/><circle cx="502" cy="30" r="2.2"/><circle cx="534" cy="30" r="2.2"/><circle cx="566" cy="30" r="2.2"/>
    <circle cx="470" cy="60" r="2.2"/><circle cx="502" cy="60" r="2.2"/><circle cx="534" cy="60" r="2.2"/><circle cx="566" cy="60" r="2.2"/>
  </g>

  <!-- Tralcio secondario -->
  <g transform="translate(170 338) rotate(-10)">
    <path d="M0 0 C8 -54 24 -104 52 -150" fill="none" stroke="#526b54" stroke-width="5" stroke-linecap="round"/>
    <path d="M14 -44 C-16 -46 -32 -66 -34 -90 C-8 -88 10 -70 14 -44 Z" fill="#71836a"/>
    <path d="M28 -86 C56 -88 72 -108 74 -132 C48 -130 32 -112 28 -86 Z" fill="#8ea183"/>
    <path d="M40 -122 C16 -132 8 -156 12 -176 C36 -166 46 -144 40 -122 Z" fill="#2f4a3d"/>
    <circle cx="54" cy="-154" r="9" fill="#d9a441"/><circle cx="54" cy="-154" r="3.5" fill="#76530f"/>
  </g>

  <!-- Tralcio principale -->
  <g transform="translate(292 372) rotate(4)">
    <path d="M0 0 C10 -84 40 -176 94 -246" fill="none" stroke="#2f4a3d" stroke-width="6" stroke-linecap="round"/>
    <path d="M10 -46 C-42 -52 -72 -86 -78 -124 C-28 -116 -2 -86 10 -46 Z" fill="#526b54"/>
    <path d="M10 -46 C-20 -66 -46 -84 -78 -124 C-60 -92 -34 -62 10 -46 Z" fill="#2f4a3d" opacity=".55"/>
    <path d="M26 -104 C82 -108 116 -140 124 -180 C74 -172 40 -142 26 -104 Z" fill="#71836a"/>
    <path d="M26 -104 C56 -128 88 -152 124 -180 C98 -146 66 -120 26 -104 Z" fill="#8ea183" opacity=".78"/>
    <path d="M44 -162 C-8 -174 -34 -210 -34 -248 C18 -236 42 -202 44 -162 Z" fill="#71836a"/>
    <path d="M44 -162 C16 -186 -10 -216 -34 -248 C-16 -210 12 -178 44 -162 Z" fill="#2f4a3d" opacity=".55"/>
    <path d="M66 -204 C112 -206 142 -234 150 -268 C110 -262 78 -238 66 -204 Z" fill="#8ea183"/>
    <path d="M90 -244 C62 -258 50 -288 54 -314 C80 -302 92 -274 90 -244 Z" fill="#526b54"/>
    <g fill="none" stroke="#fff9ef" stroke-width="2" stroke-linecap="round" opacity=".55">
      <path d="M10 -48 C-16 -66 -44 -88 -66 -110"/>
      <path d="M28 -106 C58 -130 88 -150 112 -170"/>
      <path d="M44 -164 C20 -188 -4 -216 -24 -238"/>
      <path d="M70 -206 C94 -222 118 -242 138 -258"/>
    </g>
    <g>
      <circle cx="94" cy="-264" r="16" fill="#c65f3d"/><circle cx="94" cy="-264" r="6" fill="#d9a441"/>
      <circle cx="70" cy="-284" r="11" fill="#d9a441"/><circle cx="112" cy="-288" r="11" fill="#d9a441"/>
      <circle cx="116" cy="-258" r="10" fill="#f3b29b"/><circle cx="72" cy="-252" r="10" fill="#f3b29b"/>
    </g>
  </g>

  <!-- Cartellino botanico -->
  <g transform="translate(58 272) rotate(-5)">
    <rect x="0" y="0" width="192" height="104" rx="10" fill="#20302a" opacity=".13"/>
    <rect x="-4" y="-6" width="192" height="104" rx="10" fill="#fff9ef" stroke="#c8b697" stroke-width="3"/>
    <circle cx="20" cy="18" r="7" fill="#71836a"/>
    <rect x="36" y="13" width="96" height="8" rx="4" fill="#20302a" opacity=".72"/>
    <rect x="16" y="38" width="140" height="5" rx="2.5" fill="#c8b697"/>
    <rect x="16" y="52" width="112" height="5" rx="2.5" fill="#c8b697"/>
    <rect x="16" y="66" width="126" height="5" rx="2.5" fill="#c8b697"/>
    <rect x="16" y="82" width="46" height="10" rx="5" fill="#e6eedf"/>
    <text x="39" y="90" text-anchor="middle" font-family="'Manrope Variable', 'Manrope', sans-serif" font-size="7.5" font-weight="800" letter-spacing="1" fill="#2f4a3d">FLORA</text>
    <path d="M-4 0 L0 -14 L4 0 Z" fill="#9b432d"/>
  </g>

  <!-- Segnaposto mappa -->
  <g transform="translate(512 134)">
    <circle r="46" fill="#fff9ef" opacity=".72"/>
    <circle r="46" fill="none" stroke="#2f4a3d" stroke-width="2" stroke-dasharray="4 7"/>
    <path d="M0 -22 C-16 -42 -22 -52 -22 -62 A22 22 0 1 1 22 -62 C22 -52 16 -42 0 -22 Z" fill="#c65f3d" transform="translate(0 26) scale(.92)"/>
    <circle cx="0" cy="-36" r="8" fill="#fff9ef"/>
    <path d="M-12 -22 C-30 -8 -42 10 -46 34" fill="none" stroke="#20302a" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="2 8"/>
  </g>

  <path d="M0 390 C118 358 216 376 322 398 C408 416 512 404 640 372 V420 H0 Z" fill="#c5d3bb"/>
  <g transform="translate(478 362)">
    <ellipse cx="0" cy="4" rx="26" ry="7" fill="#20302a" opacity=".12"/>
    <path d="M0 -28 L24 -4 H-24 Z" fill="#526b54"/>
    <path d="M0 -28 L24 -4 H0 Z" fill="#2f4a3d" opacity=".55"/>
  </g>
  <g transform="translate(560 380) scale(.8)">
    <ellipse cx="0" cy="4" rx="26" ry="7" fill="#20302a" opacity=".12"/>
    <path d="M0 -28 L24 -4 H-24 Z" fill="#71836a"/>
    <path d="M0 -28 L24 -4 H0 Z" fill="#526b54" opacity=".6"/>
  </g>
`;

const PLATE_EXPERIMENT = `
  <rect width="640" height="420" fill="#d9e6e3"/>
  <circle cx="544" cy="84" r="88" fill="#f1e5cc"/>
  <circle cx="544" cy="84" r="108" fill="none" stroke="#fff9ef" stroke-width="2" stroke-dasharray="3 9" opacity=".8"/>
  <path d="M0 360 C132 332 230 352 350 372 C452 388 552 372 640 340 V420 H0 Z" fill="#b9cfc9"/>

  <!-- Telaio -->
  <g transform="rotate(-2 320 212)">
    <rect x="102" y="70" width="436" height="284" rx="14" fill="#20302a" opacity=".14"/>
    <rect x="96" y="62" width="436" height="284" rx="12" fill="#fff9ef" stroke="#20302a" stroke-width="5"/>
    <rect x="116" y="84" width="396" height="236" fill="#f8f1e4"/>

    <!-- Ordito -->
    <g stroke="#71836a" stroke-width="2" opacity=".45">
      <path d="M136 84 V320 M156 84 V320 M176 84 V320 M196 84 V320 M216 84 V320 M236 84 V320 M256 84 V320 M276 84 V320 M296 84 V320 M316 84 V320 M336 84 V320 M356 84 V320 M376 84 V320 M396 84 V320 M416 84 V320 M436 84 V320 M456 84 V320 M476 84 V320 M496 84 V320"/>
    </g>

    <!-- Trama tessuta -->
    <g>
      <rect x="116" y="94" width="66" height="38" fill="#c65f3d"/><rect x="182" y="94" width="96" height="38" fill="#d9a441"/><rect x="278" y="94" width="52" height="38" fill="#f4efe5"/><rect x="330" y="94" width="84" height="38" fill="#2f4a3d"/><rect x="414" y="94" width="54" height="38" fill="#71836a"/><rect x="468" y="94" width="44" height="38" fill="#bfd4cf"/>
      <rect x="116" y="138" width="40" height="38" fill="#2f4a3d"/><rect x="156" y="138" width="74" height="38" fill="#71836a"/><rect x="230" y="138" width="64" height="38" fill="#c65f3d"/><rect x="294" y="138" width="46" height="38" fill="#d9a441"/><rect x="340" y="138" width="92" height="38" fill="#f4efe5"/><rect x="432" y="138" width="42" height="38" fill="#bfd4cf"/><rect x="474" y="138" width="38" height="38" fill="#2f4a3d"/>
      <rect x="116" y="182" width="84" height="38" fill="#d9a441"/><rect x="200" y="182" width="46" height="38" fill="#f4efe5"/><rect x="246" y="182" width="72" height="38" fill="#526b54"/><rect x="318" y="182" width="76" height="38" fill="#bfd4cf"/><rect x="394" y="182" width="58" height="38" fill="#c65f3d"/><rect x="452" y="182" width="60" height="38" fill="#f4efe5"/>
      <rect x="116" y="226" width="50" height="38" fill="#bfd4cf"/><rect x="166" y="226" width="82" height="38" fill="#c65f3d"/><rect x="248" y="226" width="54" height="38" fill="#d9a441"/><rect x="302" y="226" width="86" height="38" fill="#f4efe5"/><rect x="388" y="226" width="54" height="38" fill="#71836a"/><rect x="442" y="226" width="70" height="38" fill="#2f4a3d"/>
      <rect x="116" y="270" width="68" height="34" fill="#f4efe5"/><rect x="184" y="270" width="62" height="34" fill="#2f4a3d"/><rect x="246" y="270" width="74" height="34" fill="#71836a"/><rect x="320" y="270" width="58" height="34" fill="#c65f3d"/><rect x="378" y="270" width="48" height="34" fill="#d9a441"/><rect x="426" y="270" width="86" height="34" fill="#bfd4cf"/>
    </g>

    <!-- Trama: intreccio chiaro -->
    <g fill="#fff9ef" opacity=".2">
      <rect x="116" y="102" width="30" height="6"/><rect x="182" y="118" width="44" height="6"/><rect x="330" y="102" width="36" height="6"/><rect x="414" y="118" width="26" height="6"/><rect x="468" y="102" width="22" height="6"/>
      <rect x="156" y="146" width="34" height="6"/><rect x="230" y="162" width="28" height="6"/><rect x="340" y="146" width="42" height="6"/><rect x="432" y="162" width="22" height="6"/>
      <rect x="116" y="190" width="38" height="6"/><rect x="246" y="206" width="32" height="6"/><rect x="318" y="190" width="34" height="6"/><rect x="394" y="206" width="28" height="6"/>
      <rect x="166" y="234" width="38" height="6"/><rect x="302" y="250" width="40" height="6"/><rect x="388" y="234" width="26" height="6"/><rect x="442" y="250" width="32" height="6"/>
      <rect x="184" y="278" width="30" height="6"/><rect x="320" y="294" width="28" height="6"/><rect x="426" y="278" width="40" height="6"/>
    </g>

    <!-- Linee verticali dell'ordito sopra la trama -->
    <g stroke="#20302a" stroke-width="1.5" opacity=".16">
      <path d="M176 84 V320 M256 84 V320 M336 84 V320 M416 84 V320 M496 84 V320"/>
    </g>
  </g>

  <!-- Navetta e fili -->
  <g transform="translate(498 334) rotate(-14)">
    <rect x="-62" y="-12" width="124" height="24" rx="12" fill="#20302a" opacity=".14" transform="translate(4 5)"/>
    <path d="M-62 0 C-44 -16 44 -16 62 0 C44 16 -44 16 -62 0 Z" fill="#d9a441"/>
    <path d="M-30 -5 H30 V5 H-30 Z" fill="#fff9ef"/>
    <path d="M-24 0 H24" stroke="#c65f3d" stroke-width="3" stroke-linecap="round"/>
  </g>
  <path d="M118 346 C134 356 128 376 138 390 M196 346 C206 362 194 378 204 392 M278 346 C272 360 286 376 280 388" fill="none" stroke="#c65f3d" stroke-width="3" stroke-linecap="round" opacity=".8"/>
  <path d="M398 346 C414 358 404 374 416 388 M456 346 C448 362 462 376 454 390" fill="none" stroke="#2f4a3d" stroke-width="3" stroke-linecap="round" opacity=".75"/>
  <g fill="#20302a" opacity=".22">
    <circle cx="64" cy="54" r="3"/><circle cx="590" cy="308" r="2.5"/><circle cx="570" cy="330" r="2"/><circle cx="80" cy="378" r="2"/>
  </g>
`;

export function renderProjectPlate(
  category: ProjectCategory,
  slug: string,
  title: string,
  idPrefix = 'project-plate',
): string {
  const bodies: Readonly<Record<ProjectCategory, string>> = {
    'web-app': PLATE_WEB_APP,
    app: PLATE_APP,
    tool: PLATE_TOOL,
    experiment: PLATE_EXPERIMENT,
  };

  return renderPlate({ category, slug, title, body: bodies[category], idPrefix });
}
