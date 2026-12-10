-- Rimozione di "Trova online": annulla 0014_trova_online.sql (ramo trova-online, mai unito in main), che era stata
-- eseguita sul database di produzione. Dopo questo file lo schema torna com'era dopo la 0013.
--
-- Si può rieseguire: ogni istruzione usa "if exists".
-- Resta intatta la update_item a 5 parametri (0003_revisione_fase3.sql), quella che usa l'app.

begin;

-- update_item a 8 parametri (con marca, nome del prodotto e link)
drop function if exists public.update_item(uuid, uuid, text, text, uuid[], text, text, text);

-- Funzioni del registro delle ricerche e del segreto del server
drop function if exists public.lens_reserve(text, int, int, int);
drop function if exists public.lens_settle(text, uuid, boolean);
drop function if exists public.lens_usage();
drop function if exists public.lens_month_start();
drop function if exists public.server_secret_ok(text, text);

-- Tabelle (con i loro indici, grant e RLS)
drop table if exists public.lens_searches;
drop table if exists public.server_secrets;

-- Colonne del prodotto sui capi (con i loro vincoli check)
alter table public.items
  drop column if exists brand,
  drop column if exists product_name,
  drop column if exists product_url;

commit;

-- Supabase ricarica lo schema da solo dopo le modifiche; questa riga lo forza comunque.
notify pgrst, 'reload schema';
