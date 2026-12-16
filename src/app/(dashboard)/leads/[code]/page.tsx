import { getCurrentAccount } from '@/lib/auth/account';
import { MissingSimulationCode } from '@/components/leads/missing-simulation-code';
import { SimulationPage } from '@/components/leads/simulation-page';
import { loadSimulationByCode } from '@/lib/leads/contact-simulations';
import { simulationCodeFromRouteParam } from '@/lib/leads/simulation-code';

export default async function LeadCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code: routeCode } = await params;
  const code = simulationCodeFromRouteParam(routeCode);
  const { supabase, accountId } = await getCurrentAccount();
  const found = await loadSimulationByCode(supabase, accountId, code);
  if (!found) return <MissingSimulationCode code={code} />;
  return (
    <SimulationPage simulation={found.simulation} contactId={found.contactId} />
  );
}
