-- Clean Fit — rimozione della update_item a 5 parametri (0003_revisione_fase3.sql).
-- Da incollare ed eseguire una volta in Supabase → SQL Editor, dopo 0016_invito_passaparola.sql.
-- Poi `npm run check:db`.
--
-- Dall'unione dei sottogruppi in main (2026-12-10) l'app chiama solo la update_item a 6 parametri (con il
-- sottogruppo, 0015_sottogruppi.sql). Restano intatti quella e il trigger items_reset_subgroup, che continua a
-- svuotare il sottogruppo quando cambia la categoria (update diretti e delete_category).
--
-- Si può rieseguire: il drop usa "if exists". Se manca la versione a 6 parametri (0015 non eseguita) si ferma
-- senza togliere niente, perché l'app resterebbe senza modo di modificare un capo.

begin;

do $$
begin
  if to_regprocedure('public.update_item(uuid, uuid, text, text, uuid[], uuid)') is null then
    raise exception 'Manca la update_item a 6 parametri: eseguire prima 0015_sottogruppi.sql';
  end if;
end;
$$;

drop function if exists public.update_item(uuid, uuid, text, text, uuid[]);

commit;
