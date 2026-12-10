import type { ApproveResult } from "@/lib/access-requests";
import { welcomeEmail } from "@/lib/server/access-emails";
import { sendEmail } from "@/lib/server/brevo";
import { supabaseAsUser } from "@/lib/server/supabase-user";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Approva una richiesta di accesso e manda il benvenuto (migrazione 0016). La chiama la pagina Invita amici con il
 * token dell'amministratore: approve_request gira come lui e controlla nel database che sia un amministratore
 * approvato (altrimenti 42501 → 403). Il database dice anche se il benvenuto si può mandare (50 al giorno).
 * Se l'email non parte l'approvazione resta: la pagina lo dice.
 */
export async function POST(request: Request) {
  const caller = await supabaseAsUser(request);
  if (!caller) return Response.json({ approved: false } satisfies ApproveResult, { status: 401 });

  const body: unknown = await request.json().catch(() => null);
  const target = (body as { userId?: unknown } | null)?.userId;
  if (typeof target !== "string" || !UUID.test(target)) {
    return Response.json({ approved: false } satisfies ApproveResult, { status: 400 });
  }

  const { data, error } = await caller.supabase
    .rpc("approve_request", { target })
    .single<{ email: string; locale: string | null; send_welcome: boolean }>();
  if (error || !data) {
    const status = error?.code === "42501" ? 403 : error?.hint === "richiesta_non_trovata" ? 404 : 502;
    if (status === 502) console.error("richieste/approva: approve_request", error?.code, error?.message);
    return Response.json({ approved: false } satisfies ApproveResult, { status });
  }

  if (!data.send_welcome) return Response.json({ approved: true, welcome: "limite" } satisfies ApproveResult);
  const sent = await sendEmail(welcomeEmail(data.email, new URL(request.url).origin, data.locale));
  return Response.json({ approved: true, welcome: sent ? "inviata" : "errore" } satisfies ApproveResult);
}
