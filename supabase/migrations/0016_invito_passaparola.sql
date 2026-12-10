-- Clean Fit — Inviti "Passaparola" con approvazione dell'amministratore.
-- Da incollare ed eseguire una volta in Supabase → SQL Editor, dopo 0015_sottogruppi.sql.
-- Poi eseguire supabase/tests/0016_invito_passaparola_test.sql (non salva niente) e `npm run check:db`.
--
-- Due tipi di invito, entrambi creati solo dagli amministratori (controllo nel database):
--  - "personale": 1 uso, 7 giorni, chi si registra entra subito (come prima);
--  - "passaparola": da 1 a 50 usi (20 se non indicato), da 1 a 90 giorni (30 se non indicato); chi si registra
--    resta "in attesa" finché un amministratore non lo approva (o lo rifiuta: l'account viene eliminato).
--
-- Un account in attesa non legge né scrive niente: una policy RESTRITTIVA "solo account approvati" su ogni tabella
-- con policy personali, e lo stesso per i file del bucket "capi". Le restrittive si aggiungono alle policy esistenti
-- (devono valere entrambe), quindi quelle non cambiano. Gli account già esistenti restano approvati.
--
-- Email (dalle funzioni del server su Vercel, con la chiave di Brevo): notifica all'amministratore per ogni nuova
-- richiesta (al massimo 20 al giorno) e benvenuto a chi viene approvato (al massimo 50 al giorno). Il piano gratuito
-- di Brevo ne manda 300 al giorno in tutto, compresi i codici di Supabase. I limiti li tiene il database.
--
-- Compatibile con l'app già pubblicata: create_invite() senza parametri crea ancora un invito personale e
-- list_invites restituisce le stesse colonne di prima più il tipo.
-- Tutto in una transazione: o va a buon fine tutto, o non cambia niente.

begin;

-- ---------------------------------------------------------------------------
-- 1. Tipo di invito
-- ---------------------------------------------------------------------------
alter table public.invite_codes
  add column kind text not null default 'personale' check (kind in ('personale', 'passaparola')),
  -- Limiti del Passaparola anche sulla tabella: valgono pure per i codici scritti a mano dall'SQL Editor
  add constraint invite_codes_passaparola_limiti check (
    kind <> 'passaparola'
    or (max_uses between 1 and 50 and expires_at is not null and expires_at <= created_at + interval '90 days')
  );

-- ---------------------------------------------------------------------------
-- 2. Stato dell'account e richieste di accesso
-- ---------------------------------------------------------------------------
-- Approvato di default: tutti gli account già esistenti restano approvati. L'utente non lo può cambiare: dalla 0012
-- del profilo modifica solo recent_days.
alter table public.profiles add column approved boolean not null default true;

-- Una riga per ogni registrazione con un invito Passaparola. Nessuna policy: dal browser non si legge né si
-- modifica; la usano solo le funzioni qui sotto. Sparisce con l'account.
create table public.access_requests (
  user_id uuid primary key references auth.users (id) on delete cascade,
  invite_code text not null,
  created_at timestamptz not null default now(),
  -- Notifica all'amministratore già concessa (una sola per richiesta)
  notified_at timestamptz,
  approved_at timestamptz,
  -- Email di benvenuto concessa (conta nel limite giornaliero anche se poi Brevo non la spedisce: prudenza)
  welcome_sent_at timestamptz
);
create index access_requests_notified_idx on public.access_requests (notified_at) where notified_at is not null;
create index access_requests_welcome_idx on public.access_requests (welcome_sent_at) where welcome_sent_at is not null;

alter table public.access_requests enable row level security;
revoke all on table public.access_requests from public, anon, authenticated;

-- L'account collegato è approvato? Security definer: le policy dei profili la usano, e un invoker ricadrebbe nelle
-- stesse policy. Senza profilo (o senza accesso) restituisce false.
create function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.approved from public.profiles p where p.id = (select auth.uid())), false);
$$;

revoke execute on function public.is_approved() from public, anon;
grant execute on function public.is_approved() to authenticated;

-- Stato per la schermata dell'app: 'approvato' oppure 'in_attesa'. L'unica cosa che un account in attesa legge.
create function public.my_access_status()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_approved() then 'approvato' else 'in_attesa' end
  where (select auth.uid()) is not null;
$$;

revoke execute on function public.my_access_status() from public, anon;
grant execute on function public.my_access_status() to authenticated;

-- Amministratore = in app_admins E approvato. Tutte le funzioni degli amministratori (create_invite, list_invites,
-- disable_invite e quelle nuove) passano da qui.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_admins where user_id = (select auth.uid())) and public.is_approved();
$$;

-- ---------------------------------------------------------------------------
-- 3. Registrazione: il tipo dell'invito decide lo stato dell'account
-- ---------------------------------------------------------------------------
-- Come in 0008, in più salva il tipo in app_metadata (che l'utente non può modificare)
create or replace function public.check_invite_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  supplied text := upper(regexp_replace(coalesce(new.raw_user_meta_data ->> 'invite_code', ''), '[^A-Za-z0-9]', '', 'g'));
  accepted text;
  accepted_kind text;
begin
  update public.invite_codes
  set uses = uses + 1
  where code = supplied
    and revoked_at is null
    and (max_uses is null or uses < max_uses)
    and (expires_at is null or expires_at > now())
  returning code, kind into accepted, accepted_kind;

  if accepted is null then
    raise exception 'Codice d''invito non valido';
  end if;

  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'invite_code';
  new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('invite_code', accepted, 'invite_kind', accepted_kind);
  return new;
end;
$$;

-- Come in 0013 (profilo e 9 categorie), in più: con un invito Passaparola l'account nasce in attesa e la richiesta
-- viene registrata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  waiting boolean := coalesce(new.raw_app_meta_data ->> 'invite_kind', '') = 'passaparola';
begin
  insert into public.profiles (id, approved) values (new.id, not waiting);

  insert into public.categories (user_id, name, role, position, underlayer, preset)
  values
    (new.id, 'Giubbotti', 'capospalla', 0, false, 'giubbotti'),
    (new.id, 'Felpe', 'sopra', 1, false, 'felpe'),
    (new.id, 'T-shirt', 'sopra', 2, true, 'tshirt'),
    (new.id, 'Longsleeve', 'sopra', 3, true, 'longsleeve'),
    (new.id, 'Camicie', 'sopra', 4, false, 'camicie'),
    (new.id, 'Pantaloni lunghi', 'sotto', 5, false, 'pantaloni_lunghi'),
    (new.id, 'Pantaloncini', 'sotto', 6, false, 'pantaloncini'),
    (new.id, 'Scarpe', 'scarpe', 7, false, 'scarpe'),
    (new.id, 'Accessori', 'accessorio', 8, false, 'accessori');

  if waiting then
    insert into public.access_requests (user_id, invite_code) values (new.id, new.raw_app_meta_data ->> 'invite_code');
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Blocco degli account in attesa, nel database
-- ---------------------------------------------------------------------------
-- Una restrittiva per ogni tabella con policy personali. Una tabella nuova con policy personali deve avere anche
-- questa: `npm run check:db` lo controlla sui file delle migrazioni.
create policy "solo account approvati" on public.profiles as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.categories as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.groupings as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.items as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.item_groupings as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.outfits as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.outfit_items as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.occasions as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.saved_outfits as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.saved_outfit_items as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.saved_outfit_occasions as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));
create policy "solo account approvati" on public.subgroups as restrictive for all to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));

-- File: solo il bucket delle foto ("capi"). Per gli altri bucket la condizione è sempre vera, quindi non cambia
-- niente. Lettura, caricamento, modifica ed eliminazione.
create policy "foto: solo account approvati" on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'capi' or (select public.is_approved()))
  with check (bucket_id <> 'capi' or (select public.is_approved()));

-- ---------------------------------------------------------------------------
-- 5. Inviti (solo amministratori)
-- ---------------------------------------------------------------------------
-- Cambiano i parametri: la vecchia va tolta. Senza parametri crea ancora un invito personale (app già pubblicata).
drop function public.create_invite();

create function public.create_invite(invite_kind text default 'personale', use_limit int default null, valid_days int default null)
returns table (code text, kind text, max_uses int, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uses_wanted int;
  days_wanted int;
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato' using errcode = '42501';
  end if;

  if invite_kind = 'personale' then
    -- Sempre 1 uso e 7 giorni, qualunque cosa arrivi
    uses_wanted := 1;
    days_wanted := 7;
  elsif invite_kind = 'passaparola' then
    uses_wanted := coalesce(use_limit, 20);
    days_wanted := coalesce(valid_days, 30);
    if uses_wanted not between 1 and 50 then
      raise exception 'Usi fuori dai limiti (da 1 a 50)' using errcode = '22023', hint = 'limite_usi';
    end if;
    if days_wanted not between 1 and 90 then
      raise exception 'Giorni fuori dai limiti (da 1 a 90)' using errcode = '22023', hint = 'limite_giorni';
    end if;
  else
    raise exception 'Tipo di invito sconosciuto' using errcode = '22023';
  end if;

  return query
    insert into public.invite_codes (kind, max_uses, expires_at, created_by)
    values (invite_kind, uses_wanted, now() + make_interval(days => days_wanted), (select auth.uid()))
    returning invite_codes.code, invite_codes.kind, invite_codes.max_uses, invite_codes.expires_at;
end;
$$;

revoke execute on function public.create_invite(text, int, int) from public, anon;
grant execute on function public.create_invite(text, int, int) to authenticated;

-- Come in 0008, con il tipo e, per ogni persona registrata, lo stato: non_verificato, in_attesa, approvato.
-- Cambia il tipo restituito: va ricreata.
drop function public.list_invites();

create function public.list_invites()
returns table (
  code text,
  kind text,
  max_uses int,
  uses int,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz,
  used_by jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato' using errcode = '42501';
  end if;
  return query
    select i.code, i.kind, i.max_uses, i.uses, i.expires_at, i.revoked_at, i.created_at,
           coalesce(
             (select jsonb_agg(
                       jsonb_build_object(
                         'email', u.email,
                         'at', u.created_at,
                         'confirmed', u.email_confirmed_at is not null,
                         'status', case
                           when u.email_confirmed_at is null then 'non_verificato'
                           when coalesce(p.approved, false) then 'approvato'
                           else 'in_attesa'
                         end)
                       order by u.created_at)
              from auth.users u
              left join public.profiles p on p.id = u.id
              where u.raw_app_meta_data ->> 'invite_code' = i.code),
             '[]'::jsonb)
    from public.invite_codes i
    order by i.created_at desc;
end;
$$;

revoke execute on function public.list_invites() from public, anon;
grant execute on function public.list_invites() to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Richieste di accesso
-- ---------------------------------------------------------------------------
-- Inizio del giorno di oggi, ora italiana: i limiti giornalieri delle email ripartono a mezzanotte.
create function public.rome_day_start()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select date_trunc('day', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome';
$$;

revoke execute on function public.rome_day_start() from public, anon, authenticated;

-- Richieste da decidere (solo amministratori): account in attesa che hanno verificato l'email, i più vecchi primi.
create function public.list_access_requests()
returns table (user_id uuid, email text, invite_code text, requested_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato' using errcode = '42501';
  end if;
  return query
    select r.user_id, u.email::text, r.invite_code, r.created_at
    from public.access_requests r
    join auth.users u on u.id = r.user_id
    join public.profiles p on p.id = r.user_id
    where not p.approved and u.email_confirmed_at is not null
    order by r.created_at;
end;
$$;

revoke execute on function public.list_access_requests() from public, anon;
grant execute on function public.list_access_requests() to authenticated;

-- Approva (solo amministratori). Restituisce email e lingua per il benvenuto, e se l'email si può mandare: al massimo
-- 50 benvenuti al giorno (il blocco mette in fila due approvazioni contemporanee).
create function public.approve_request(target uuid)
returns table (email text, locale text, send_welcome boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato' using errcode = '42501';
  end if;

  update public.profiles p
  set approved = true
  where p.id = target
    and not p.approved
    and exists (select 1 from auth.users u where u.id = target and u.email_confirmed_at is not null);
  if not found then
    raise exception 'Richiesta non trovata' using hint = 'richiesta_non_trovata';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('access_requests:welcome', 0));
  allowed := (select count(*) from public.access_requests r where r.welcome_sent_at >= public.rome_day_start()) < 50;

  update public.access_requests r
  set approved_at = now(),
      welcome_sent_at = case when allowed then now() else r.welcome_sent_at end
  where r.user_id = target;

  return query
    select u.email::text, nullif(u.raw_user_meta_data ->> 'locale', ''), allowed
    from auth.users u
    where u.id = target;
end;
$$;

revoke execute on function public.approve_request(uuid) from public, anon;
grant execute on function public.approve_request(uuid) to authenticated;

-- Rifiuta (solo amministratori): elimina l'account, ma solo se è ancora in attesa (mai un account approvato, mai il
-- proprio) e senza foto (un account in attesa non ne può caricare: controllo di prudenza, come in delete_account).
create function public.reject_request(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Non autorizzato' using errcode = '42501';
  end if;
  if target = (select auth.uid())
     or not exists (select 1 from public.profiles p where p.id = target and not p.approved) then
    raise exception 'Richiesta non trovata' using hint = 'richiesta_non_trovata';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'capi' and name like target::text || '/%') then
    raise exception 'Nella cartella restano delle foto' using hint = 'foto_rimaste';
  end if;
  delete from auth.users where id = target;
end;
$$;

revoke execute on function public.reject_request(uuid) from public, anon;
grant execute on function public.reject_request(uuid) to authenticated;

-- "Elimina richiesta" dalla schermata di attesa: l'account in attesa elimina se stesso (solo se è in attesa).
create function public.withdraw_access_request()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null or not exists (select 1 from public.profiles p where p.id = uid and not p.approved) then
    raise exception 'Nessuna richiesta in attesa' using hint = 'richiesta_non_trovata';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'capi' and name like uid::text || '/%') then
    raise exception 'Nella cartella restano delle foto' using hint = 'foto_rimaste';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.withdraw_access_request() from public, anon;
grant execute on function public.withdraw_access_request() to authenticated;

-- Notifica all'amministratore per la richiesta dell'account collegato: la chiama la funzione del server (con il token
-- di chi è in attesa). true = mandala adesso. Una sola volta per richiesta, solo con l'email verificata, al massimo
-- 20 al giorno per tutta l'app: oltre il limite restituisce false e la richiesta verrà notificata un altro giorno.
create function public.claim_request_notification()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Non autenticato' using errcode = '42501';
  end if;
  if not exists (
    select 1
    from public.access_requests r
    join public.profiles p on p.id = r.user_id
    join auth.users u on u.id = r.user_id
    where r.user_id = uid and r.notified_at is null and not p.approved and u.email_confirmed_at is not null
  ) then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('access_requests:notify', 0));
  if (select count(*) from public.access_requests r where r.notified_at >= public.rome_day_start()) >= 20 then
    return false;
  end if;

  update public.access_requests set notified_at = now() where user_id = uid and notified_at is null;
  return found;
end;
$$;

revoke execute on function public.claim_request_notification() from public, anon;
grant execute on function public.claim_request_notification() to authenticated;

commit;

-- Supabase ricarica lo schema da solo dopo le modifiche; questa riga lo forza comunque.
notify pgrst, 'reload schema';
