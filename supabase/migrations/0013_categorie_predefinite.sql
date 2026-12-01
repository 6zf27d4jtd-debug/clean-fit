-- Lingue, fase 4: le categorie predefinite si mostrano nella lingua dell'app finché l'utente non le rinomina.
-- categories.preset dice quale categoria predefinita è (es. 'felpe'); il nome salvato resta quello italiano.
-- Rinominare una categoria toglie il preset: da lì vale il nome scritto dall'utente, in qualsiasi lingua.
-- L'utente non può impostare né cambiare il preset: lo fanno solo questa migrazione e la registrazione.

alter table public.categories
  add column preset text
  constraint categories_preset_valido check (preset in (
    'giubbotti', 'felpe', 'tshirt', 'longsleeve', 'camicie', 'pantaloni_lunghi', 'pantaloncini', 'scarpe', 'accessori'
  ));

-- Account esistenti: solo le categorie che hanno ancora il nome originale (quelle rinominate restano come sono)
update public.categories
set preset = case name
  when 'Giubbotti' then 'giubbotti'
  when 'Felpe' then 'felpe'
  when 'T-shirt' then 'tshirt'
  when 'Longsleeve' then 'longsleeve'
  when 'Camicie' then 'camicie'
  when 'Pantaloni lunghi' then 'pantaloni_lunghi'
  when 'Pantaloncini' then 'pantaloncini'
  when 'Scarpe' then 'scarpe'
  when 'Accessori' then 'accessori'
end
where name in (
  'Giubbotti', 'Felpe', 'T-shirt', 'Longsleeve', 'Camicie', 'Pantaloni lunghi', 'Pantaloncini', 'Scarpe', 'Accessori'
);

-- Dal browser (ruoli anon/authenticated): categorie nuove senza preset; nel cambio di nome il preset si toglie,
-- altrimenti resta quello di prima. La registrazione (handle_new_user, security definer) non passa da qui.
create function public.categories_preset_guard()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('anon', 'authenticated') then
      new.preset := null;
    end if;
  elsif new.name is distinct from old.name then
    new.preset := null;
  else
    new.preset := old.preset;
  end if;
  return new;
end;
$$;

revoke all on function public.categories_preset_guard() from public, anon, authenticated;

create trigger categories_preset_guard
  before insert or update on public.categories
  for each row execute function public.categories_preset_guard();

-- Nuovi account: come nella 0004, con il preset
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);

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

  return new;
end;
$$;

-- Riepilogo per la Home (come nella 0010) con il preset. Cambia il tipo restituito: va ricreata.
drop function public.category_summaries();

create function public.category_summaries()
returns table (id uuid, name text, preset text, role text, "position" int, item_count bigint, cover_path text)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.id, c.name, c.preset, c.role, c.position,
         count(i.id),
         coalesce(
           c.cover_photo_path,
           (array_agg(i.front_path) filter (where i.id = c.cover_item_id))[1],
           (array_agg(i.front_path order by i.created_at desc) filter (where i.id is not null))[1]
         )
  from public.categories c
  left join public.items i on i.category_id = c.id
  group by c.id
  order by c.position, c.name;
$$;

revoke execute on function public.category_summaries() from public, anon;
grant execute on function public.category_summaries() to authenticated;
