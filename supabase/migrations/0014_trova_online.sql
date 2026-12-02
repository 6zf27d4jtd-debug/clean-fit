-- "Trova online": ricerca del capo con Google Lens (SerpApi) dalla funzione del server /api/trova-online/cerca.
--
-- 1. Marca, nome del prodotto e link della pagina sui capi (facoltativi, modificabili).
-- 2. Registro delle ricerche, con limiti controllati dal database: niente superamenti con richieste simultanee.
--    Solo il server (che conosce LENS_SERVER_SECRET) registra e restituisce ricerche; dal browser si legge solo
--    quante ne sono state usate (lens_usage).
--
-- Dopo aver eseguito questo file, inserire l'impronta del segreto (una volta sola, dall'SQL Editor). L'impronta si
-- calcola sul Mac, così il segreto non passa da Supabase: printf %s '<LENS_SERVER_SECRET>' | shasum -a 256
--   insert into public.server_secrets (name, hash)
--   values ('lens', decode('<impronta esadecimale>', 'hex'))
--   on conflict (name) do update set hash = excluded.hash;

begin;

-- ---------------------------------------------------------------------------
-- 1. Dati del prodotto sul capo
-- ---------------------------------------------------------------------------
alter table public.items
  add column brand text check (char_length(brand) <= 60),
  add column product_name text check (char_length(product_name) <= 200),
  add column product_url text check (char_length(product_url) <= 2000 and product_url ~ '^https://[^\s]+$');

-- update_item con i dati del prodotto. È una funzione nuova accanto a quella di prima (stesso nome, parametri in
-- più): l'app già pubblicata continua a chiamare quella vecchia, che non tocca i campi nuovi.
create function public.update_item(
  item uuid,
  category uuid,
  color text,
  notes text,
  grouping_ids uuid[],
  brand text,
  product_name text,
  product_url text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.items
  set category_id = category,
      color = nullif(trim(update_item.color), ''),
      notes = nullif(trim(update_item.notes), ''),
      brand = nullif(trim(update_item.brand), ''),
      product_name = nullif(trim(update_item.product_name), ''),
      product_url = nullif(trim(update_item.product_url), ''),
      updated_at = now()
  where id = item;
  if not found then
    raise exception 'Capo non trovato';
  end if;

  delete from public.item_groupings
  where item_id = item and grouping_id <> all (grouping_ids);

  insert into public.item_groupings (item_id, grouping_id)
  select item, g from unnest(grouping_ids) as g
  on conflict (item_id, grouping_id) do nothing;
end;
$$;

revoke execute on function public.update_item(uuid, uuid, text, text, uuid[], text, text, text) from public, anon;
grant execute on function public.update_item(uuid, uuid, text, text, uuid[], text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Segreti del server (solo l'impronta SHA-256). Nessuna policy: invisibile dal browser.
-- ---------------------------------------------------------------------------
create table public.server_secrets (
  name text primary key,
  hash bytea not null
);
alter table public.server_secrets enable row level security;
revoke all on table public.server_secrets from public, anon, authenticated;

create function public.server_secret_ok(secret_name text, secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(secret is not null and char_length(secret) >= 32 and exists (
    select 1 from public.server_secrets s
    where s.name = secret_name and s.hash = sha256(convert_to(secret, 'UTF8'))
  ), false);
$$;
revoke execute on function public.server_secret_ok(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Registro delle ricerche
-- ---------------------------------------------------------------------------
-- status: 'riservata' mentre la ricerca è in corso, 'ok' se conta. Le ricerche non andate a buon fine si
-- cancellano. Una 'riservata' rimasta tale (funzione del server interrotta) conta comunque: prudenza.
-- user_id diventa vuoto se l'account viene eliminato: la ricerca resta nel conteggio di tutti.
create table public.lens_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  status text not null default 'riservata' check (status in ('riservata', 'ok'))
);
create index lens_searches_created_idx on public.lens_searches (created_at);
create index lens_searches_user_idx on public.lens_searches (user_id, created_at);

alter table public.lens_searches enable row level security;
revoke all on table public.lens_searches from public, anon, authenticated;

-- Inizio del mese in corso, ora italiana: il conteggio del mese si azzera il 1° alle 00:00.
create function public.lens_month_start()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome';
$$;
revoke execute on function public.lens_month_start() from public, anon, authenticated;

-- Riserva una ricerca per l'utente se nessun limite è raggiunto. I limiti li passa il server
-- (costanti in src/lib/lens-limits.ts): solo lui conosce il segreto, quindi non si possono alzare dal browser.
-- Restituisce l'id della ricerca, oppure quale limite è raggiunto: 'mese' (tutti), 'persona', 'ora'.
create function public.lens_reserve(secret text, monthly_global int, monthly_user int, hourly int)
returns table (search_id uuid, blocked text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  month_start timestamptz := public.lens_month_start();
  new_id uuid;
begin
  if uid is null or not public.server_secret_ok('lens', secret) then
    raise exception 'Non autorizzato' using errcode = '42501';
  end if;

  -- Una riserva alla volta per tutta l'app: due richieste simultanee non superano mai i limiti
  perform pg_advisory_xact_lock(hashtext('public.lens_searches'));

  -- Pulizia: il registro serve solo per i limiti
  delete from public.lens_searches where created_at < now() - interval '13 months';

  if (select count(*) from public.lens_searches where created_at >= month_start) >= monthly_global then
    return query select null::uuid, 'mese'::text;
    return;
  end if;
  if (select count(*) from public.lens_searches where user_id = uid and created_at >= month_start) >= monthly_user then
    return query select null::uuid, 'persona'::text;
    return;
  end if;
  if (select count(*) from public.lens_searches where created_at > now() - interval '1 hour') >= hourly then
    return query select null::uuid, 'ora'::text;
    return;
  end if;

  insert into public.lens_searches (user_id) values (uid) returning id into new_id;
  return query select new_id, null::text;
end;
$$;
revoke execute on function public.lens_reserve(text, int, int, int) from public, anon;
grant execute on function public.lens_reserve(text, int, int, int) to authenticated;

-- Esito della ricerca: se conta resta ('ok'), altrimenti si cancella e non pesa sui limiti.
create function public.lens_settle(secret text, search uuid, counted boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.server_secret_ok('lens', secret) then
    raise exception 'Non autorizzato' using errcode = '42501';
  end if;
  if counted then
    update public.lens_searches set status = 'ok' where id = search and user_id = uid;
  else
    delete from public.lens_searches where id = search and user_id = uid and status = 'riservata';
  end if;
end;
$$;
revoke execute on function public.lens_settle(text, uuid, boolean) from public, anon;
grant execute on function public.lens_settle(text, uuid, boolean) to authenticated;

-- Ricerche usate, per mostrare quante ne restano: dell'utente e di tutti in questo mese, di tutti nell'ultima ora.
-- Solo numeri: nessun dato di altre persone.
create function public.lens_usage()
returns table (user_month int, global_month int, last_hour int)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (count(*) filter (where user_id = auth.uid() and created_at >= public.lens_month_start()))::int,
    (count(*) filter (where created_at >= public.lens_month_start()))::int,
    (count(*) filter (where created_at > now() - interval '1 hour'))::int
  from public.lens_searches
  where auth.uid() is not null and created_at >= least(public.lens_month_start(), now() - interval '1 hour');
$$;
revoke execute on function public.lens_usage() from public, anon;
grant execute on function public.lens_usage() to authenticated;

commit;
