// POST /api/v1/leads/simulations — store one landing simulation.
// Scope: leads:write. No benefit is calculated: the raw request is
// saved, the contact is found or created by phone, and a deal is opened.

import { NextResponse } from 'next/server';

import { requireApiKey } from '@/lib/auth/api-context';
import { fail, ok, toApiErrorResponse } from '@/lib/api/v1/respond';
import { ContactError } from '@/lib/api/v1/contacts';
import { receiveSimulation } from '@/lib/leads/receive-simulation';
import { SimulationPayloadError } from '@/lib/leads/simulation-payload';

function contactPageUrl(request: Request, contactId: string): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(
    /\/+$/,
    ''
  );
  const base = configured || new URL(request.url).origin;
  return `${base}/contacts?contact=${encodeURIComponent(contactId)}`;
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'leads:write');
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = null;
    }

    const result = await receiveSimulation(ctx.supabase, {
      accountId: ctx.accountId,
      body,
      contactUrlFor: (contactId) => contactPageUrl(request, contactId),
    });
    return ok(result, 201);
  } catch (err) {
    if (err instanceof SimulationPayloadError) {
      return NextResponse.json(
        {
          error: {
            code: 'bad_request',
            message: 'Invalid simulation payload',
            fields: err.fields,
          },
        },
        { status: 400 }
      );
    }
    if (err instanceof ContactError) {
      return fail(
        err.status === 400 ? 'bad_request' : 'internal',
        err.message,
        err.status
      );
    }
    return toApiErrorResponse(err);
  }
}
