import { NAQSH_PATH, NAQSH_VIEWBOX } from '@/assets/naqshMark';

/** The little Naqsh badge (yellow ring, stitched edge, نقش in indigo) as an image, for shirts in pictures. */
export const makeMark = () =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="#F3D64B"/><circle cx="50" cy="50" r="38" fill="none" stroke="#1D2357" stroke-width="2.5" stroke-dasharray="5 4"/><svg x="20" y="22" width="60" height="56" viewBox="${NAQSH_VIEWBOX}"><path fill="#1D2357" d="${NAQSH_PATH}"/></svg></svg>`
  );
