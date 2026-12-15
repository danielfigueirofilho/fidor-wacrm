import Image from 'next/image';
import { cn } from '@/lib/utils';

// Marca da Fidor, usada no lugar do ícone e do nome do wacrm.
// O PNG fica em public/ porque o favicon (src/app/icon.tsx) também lê o arquivo.

export const BRAND_NAME = 'Fidor CRM';
export const BRAND_MARK_PATH = '/brand/fidor-mark.png';

export function FidorMark({ className }: { className?: string }) {
  return (
    <Image
      src={BRAND_MARK_PATH}
      alt="Fidor"
      width={64}
      height={64}
      priority
      className={cn('h-8 w-8 shrink-0', className)}
    />
  );
}
