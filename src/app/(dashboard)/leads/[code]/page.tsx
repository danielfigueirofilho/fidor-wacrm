import { redirect } from 'next/navigation';

import { getCurrentAccount } from '@/lib/auth/account';
import { MissingSimulationCode } from '@/components/leads/missing-simulation-code';
import { findSimulationContactId } from '@/lib/leads/contact-simulations';

export default async function LeadCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const { supabase, accountId } = await getCurrentAccount();
  const contactId = await findSimulationContactId(supabase, accountId, code);
  if (contactId) {
    redirect(`/contacts?contact=${encodeURIComponent(contactId)}`);
  }
  return <MissingSimulationCode code={code} />;
}
