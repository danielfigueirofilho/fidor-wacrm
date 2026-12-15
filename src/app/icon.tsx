import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { BRAND_MARK_PATH } from '@/components/brand/fidor-brand';

// Fidor: favicon com a marca da Fidor, a mesma da barra lateral
// (src/components/brand/fidor-brand.tsx). Next.js renders this at
// build time and auto-injects <link rel="icon"> into <head>.

export const size = { width: 32, height: 32 };
export const contentType = 'image/png';

export default async function Icon() {
  const mark = await readFile(join(process.cwd(), 'public', BRAND_MARK_PATH));
  const src = `data:image/png;base64,${mark.toString('base64')}`;

  return new ImageResponse(
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} width={size.width} height={size.height} alt="" />,
    { ...size }
  );
}
