-- Clean Fit — Sottogruppi dentro le categorie (es. T-shirt → "Bianche", "Nere").
-- Da incollare ed eseguire una volta in Supabase → SQL Editor, dopo 0014_rimozione_trova_online.sql.
-- Poi eseguire supabase/tests/0015_sottogruppi_test.sql (non salva niente) e `npm run check:db`.
--
-- Regole, tutte controllate dal database (valgono anche per chi chiama l'API saltando l'app):
--  - facoltativi: items.subgroup_id vuoto = capo senza sottogruppo, come prima;
--  - un capo sta al massimo in un sottogruppo (una colonna), e solo della sua categoria e del suo proprietario
--    (chiave esterna composta: sottogruppo, categoria, proprietario);
--  - eliminando un sottogruppo si svuota solo items.subgroup_id: il capo resta nella sua categoria;
--  - cambiando categoria a un capo il sottogruppo si svuota da solo (anche con delete_category e con la
--    update_item a 5 parametri dell'app già pubblicata);
--  - al massimo 20 sottogruppi per categoria, nome da 1 a 30 caratteri, mai due nomi uguali (senza distinguere
--    maiuscole) nella stessa categoria;
--  - si eliminano a cascata con la categoria e con l'account.
--
-- Compatibile con l'app già pubblicata: aggiunge soltanto (tabella, colonna vuota, funzioni nuove).
-- Tutto in una transazione: o va a buon fine tutto, o non cambia niente.

begin;

-- ---------------------------------------------------------------------------
-- 1. Sottogruppi
-- ---------------------------------------------------------------------------
create table public.subgroups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 30 and char_length(name) <= 30),
  position int not null default 0,
  created_at timestamptz not null default now(),
  -- Destinazione della chiave esterna dei capi: sottogruppo, categoria e proprietario insieme
  unique (id, category_id, user_id),
  -- La categoria deve essere dello stesso utente; i sottogruppi spariscono con la categoria
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);

-- "Bianche" e " bianche" nella stessa categoria sono lo stesso nome; in due categorie diverse vanno bene
create unique index subgroups_category_name_idx on public.subgroups (category_id, lower(btrim(name)));
create index subgroups_user_idx on public.subgroups (user_id);

alter table public.subgroups enable row level security;

create policy "sottogruppi personali" on public.subgroups
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Dal browser si cambiano solo nome e ordine: mai categoria o proprietario (spostare un sottogruppo vuoto in
-- un'altra categoria aggirerebbe il limite di 20)
revoke update on table public.subgroups from anon, authenticated;
grant update (name, position) on table public.subgroups to authenticated;

-- Al massimo 20 sottogruppi per categoria. Il blocco per categoria mette in fila due creazioni contemporanee.
-- L'app riconosce l'errore dal suggerimento 'limite_sottogruppi'.
create function public.check_subgroup_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('subgroups:' || new.category_id::text, 0));
  if (select count(*) from public.subgroups where category_id = new.category_id) >= 20 then
    raise exception 'Hai raggiunto il limite di 20 sottogruppi per categoria' using hint = 'limite_sottogruppi';
  end if;
  return new;
end;
$$;

revoke all on function public.check_subgroup_limit() from public, anon, authenticated;

create trigger check_subgroup_limit
  before insert on public.subgroups
  for each row execute function public.check_subgroup_limit();

-- ---------------------------------------------------------------------------
-- 2. Sottogruppo del capo
-- ---------------------------------------------------------------------------
-- Chiave esterna composta: il sottogruppo deve avere la stessa categoria e lo stesso proprietario del capo.
-- Con subgroup_id vuoto la chiave non si controlla (MATCH SIMPLE): il capo non ha sottogruppo.
-- "on delete set null (subgroup_id)": eliminando il sottogruppo si svuota SOLO subgroup_id, mai category_id
-- o user_id (che sono nella chiave ma non possono restare vuoti).
alter table public.items
  add column subgroup_id uuid,
  add constraint items_subgroup_fkey
    foreign key (subgroup_id, category_id, user_id) references public.subgroups (id, category_id, user_id)
    on delete set null (subgroup_id);

create index items_subgroup_idx on public.items (subgroup_id) where subgroup_id is not null;

-- Cambio di categoria: se nella stessa modifica il sottogruppo non cambia, si svuota. È un trigger BEFORE,
-- quindi avviene prima del controllo della chiave esterna e il salvataggio non viene rifiutato.
-- Vale anche per delete_category (sposta i capi) e per la update_item a 5 parametri.
create function public.items_reset_subgroup()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.category_id is distinct from old.category_id and new.subgroup_id is not distinct from old.subgroup_id then
    new.subgroup_id := null;
  end if;
  return new;
end;
$$;

revoke all on function public.items_reset_subgroup() from public, anon, authenticated;

create trigger items_reset_subgroup
  before update of category_id on public.items
  for each row execute function public.items_reset_subgroup();

-- ---------------------------------------------------------------------------
-- 3. Funzioni
-- ---------------------------------------------------------------------------
-- Nuovo ordine dei sottogruppi di una categoria, tutto insieme: `ids` nell'ordine voluto.
-- Security invoker: le RLS valgono come sempre, si riordinano solo i propri.
create function public.reorder_subgroups(category uuid, ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.subgroups s
  set position = o.ord - 1
  from unnest(ids) with ordinality as o(id, ord)
  where s.id = o.id and s.category_id = category;
$$;

revoke execute on function public.reorder_subgroups(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_subgroups(uuid, uuid[]) to authenticated;

-- update_item con il sottogruppo. È una funzione nuova accanto a quella a 5 parametri (stesso nome, un
-- parametro in più): l'app già pubblicata continua a chiamare quella, che non tocca il sottogruppo
-- (si svuota solo se cambia la categoria, per il trigger qui sopra).
-- Il sottogruppo scelto si controlla qui, prima dell'update: cambiando categoria e lasciando il sottogruppo di
-- prima, il trigger lo svuoterebbe e la modifica passerebbe in silenzio invece di essere rifiutata.
create function public.update_item(
  item uuid,
  category uuid,
  color text,
  notes text,
  grouping_ids uuid[],
  subgroup uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if subgroup is not null and not exists (
    select 1 from public.subgroups s
    where s.id = subgroup and s.category_id = category and s.user_id = (select auth.uid())
  ) then
    raise exception 'Il sottogruppo non appartiene alla categoria del capo' using errcode = '23503';
  end if;

  update public.items
  set category_id = category,
      subgroup_id = subgroup,
      color = nullif(trim(update_item.color), ''),
      notes = nullif(trim(update_item.notes), ''),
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

revoke execute on function public.update_item(uuid, uuid, text, text, uuid[], uuid) from public, anon;
grant execute on function public.update_item(uuid, uuid, text, text, uuid[], uuid) to authenticated;

commit;

-- Supabase ricarica lo schema da solo dopo le modifiche; questa riga lo forza comunque.
notify pgrst, 'reload schema';
