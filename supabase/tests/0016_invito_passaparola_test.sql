-- Prova della migrazione 0016_invito_passaparola.sql, da incollare ed eseguire nell'SQL Editor di Supabase DOPO la
-- migrazione. NON SALVA NIENTE: tutto sta in un solo blocco che alla fine si annulla da sé con un errore voluto.
--
-- Esito:
--  - "OK: tutti i … test superati…" (mostrato come errore, in rosso): è il risultato giusto, ed è proprio quel
--    finto errore ad annullare utenti, inviti e richieste di prova;
--  - "TEST FALLITO: …": qualcosa non va, il messaggio dice cosa. Anche in questo caso non resta niente.
--
-- Utenti di prova (con codici d'invito di prova): ADM amministratore, P1 con invito personale, W e U con un invito
-- Passaparola (2 usi), 50 account in attesa per provare i limiti giornalieri delle email. Si agisce come ciascuno
-- con il ruolo `authenticated` e il suo id nel token (come fa l'app): RLS e permessi valgono come dal telefono.

do $$
declare
  adm uuid := gen_random_uuid();
  p1 uuid := gen_random_uuid();
  w uuid := gen_random_uuid();
  u uuid := gen_random_uuid();
  dummies uuid[] := '{}';
  d uuid;
  w_cat uuid;
  x text;
  inv record;
  rec record;
  t text;
  n int;
  ok boolean;
  v_hint text;
  owned_tables text[] := array[
    'profiles', 'categories', 'groupings', 'items', 'item_groupings', 'outfits', 'outfit_items', 'occasions',
    'saved_outfits', 'saved_outfit_items', 'saved_outfit_occasions', 'subgroups'];
  tests int := 0;
begin
  -- -------------------------------------------------------------------------
  -- Preparazione (come amministratore del database)
  -- -------------------------------------------------------------------------
  -- Gli account esistenti restano approvati (prima di creare quelli di prova)
  if exists (select 1 from public.profiles where not approved) then
    raise exception 'TEST FALLITO: 0. ci sono account esistenti non approvati';
  end if;

  insert into public.invite_codes (code, max_uses, note) values ('TESTINVITO16PERS', 5, 'test 0016, annullato');
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values
    (adm, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-0016-adm@example.invalid',
     now(), '{"invite_code": "TESTINVITO16PERS"}', '{}', now(), now()),
    (p1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-0016-p1@example.invalid',
     now(), '{"invite_code": "TESTINVITO16PERS"}', '{}', now(), now());
  insert into public.app_admins (user_id) values (adm);
  tests := tests + 1;

  -- =========================================================================
  -- Amministratore: creazione degli inviti e limiti
  -- =========================================================================
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1. Senza parametri (app già pubblicata): personale, 1 uso, 7 giorni
  select * into inv from public.create_invite();
  if inv.kind <> 'personale' or inv.max_uses <> 1
     or abs(extract(epoch from inv.expires_at - (now() + interval '7 days'))) > 60 then
    raise exception 'TEST FALLITO: 1. create_invite() non ha creato un invito personale da 1 uso e 7 giorni';
  end if;
  -- Personale con altri valori: restano 1 uso e 7 giorni
  select * into inv from public.create_invite('personale', 30, 60);
  if inv.max_uses <> 1 or inv.expires_at > now() + interval '8 days' then
    raise exception 'TEST FALLITO: 1. un invito personale ha accettato usi o giorni diversi';
  end if;
  tests := tests + 1;

  -- 2. Passaparola: valori predefiniti 20 usi e 30 giorni; valori scelti
  select * into inv from public.create_invite('passaparola');
  if inv.kind <> 'passaparola' or inv.max_uses <> 20
     or abs(extract(epoch from inv.expires_at - (now() + interval '30 days'))) > 60 then
    raise exception 'TEST FALLITO: 2. Passaparola senza valori non ha 20 usi e 30 giorni';
  end if;
  select * into inv from public.create_invite('passaparola', 2, 10);
  x := inv.code;
  if inv.max_uses <> 2 then raise exception 'TEST FALLITO: 2. Passaparola con 2 usi non salvato'; end if;
  tests := tests + 1;

  -- 3. Passaparola fuori dai limiti, e tipo sconosciuto: rifiutati
  ok := false;
  begin
    perform public.create_invite('passaparola', 51, 10);
  exception when invalid_parameter_value then
    get stacked diagnostics v_hint = pg_exception_hint;
    ok := v_hint = 'limite_usi';
  end;
  if not ok then raise exception 'TEST FALLITO: 3. accettati 51 usi'; end if;
  ok := false;
  begin
    perform public.create_invite('passaparola', 0, 10);
  exception when invalid_parameter_value then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 3. accettati 0 usi'; end if;
  ok := false;
  begin
    perform public.create_invite('passaparola', 20, 91);
  exception when invalid_parameter_value then
    get stacked diagnostics v_hint = pg_exception_hint;
    ok := v_hint = 'limite_giorni';
  end;
  if not ok then raise exception 'TEST FALLITO: 3. accettati 91 giorni'; end if;
  ok := false;
  begin
    perform public.create_invite('passaparola', 20, 0);
  exception when invalid_parameter_value then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 3. accettati 0 giorni'; end if;
  ok := false;
  begin
    perform public.create_invite('altro');
  exception when invalid_parameter_value then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 3. accettato un tipo di invito sconosciuto'; end if;
  tests := tests + 1;

  -- 4. Limiti anche sulla tabella (codici scritti a mano dall'SQL Editor)
  reset role;
  ok := false;
  begin
    insert into public.invite_codes (kind, max_uses, expires_at) values ('passaparola', 60, now() + interval '10 days');
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 4. la tabella ha accettato un Passaparola da 60 usi'; end if;
  ok := false;
  begin
    insert into public.invite_codes (kind, max_uses, expires_at) values ('passaparola', 10, now() + interval '100 days');
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 4. la tabella ha accettato un Passaparola da 100 giorni'; end if;
  ok := false;
  begin
    insert into public.invite_codes (kind, max_uses, expires_at) values ('passaparola', 10, null);
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 4. la tabella ha accettato un Passaparola senza scadenza'; end if;
  tests := tests + 1;

  -- =========================================================================
  -- Utente non amministratore: niente funzioni degli amministratori
  -- =========================================================================
  perform set_config('request.jwt.claims', json_build_object('sub', p1, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 5. Tutte rifiutate con 42501
  n := 0;
  begin perform public.create_invite(); exception when insufficient_privilege then n := n + 1; end;
  begin perform public.create_invite('passaparola', 5, 5); exception when insufficient_privilege then n := n + 1; end;
  begin perform public.list_invites(); exception when insufficient_privilege then n := n + 1; end;
  begin perform public.list_access_requests(); exception when insufficient_privilege then n := n + 1; end;
  begin perform public.approve_request(p1); exception when insufficient_privilege then n := n + 1; end;
  begin perform public.reject_request(p1); exception when insufficient_privilege then n := n + 1; end;
  begin perform public.disable_invite(x); exception when insufficient_privilege then n := n + 1; end;
  if n <> 7 then
    raise exception 'TEST FALLITO: 5. un utente non amministratore ha usato % funzioni degli amministratori', 7 - n;
  end if;
  if public.is_admin() then raise exception 'TEST FALLITO: 5. is_admin vero per un utente normale'; end if;
  if public.my_access_status() <> 'approvato' then
    raise exception 'TEST FALLITO: 5. un account con invito personale non è approvato';
  end if;
  tests := tests + 1;

  -- =========================================================================
  -- Registrazione con il Passaparola (2 usi): W e U in attesa, il terzo rifiutato
  -- =========================================================================
  reset role;
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values
    (w, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-0016-w@example.invalid',
     json_build_object('invite_code', x, 'locale', 'de')::jsonb, '{}', now(), now()),
    (u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-0016-u@example.invalid',
     json_build_object('invite_code', x)::jsonb, '{}', now(), now());

  -- 6. Stato dopo la registrazione
  if (select approved from public.profiles where id = w) is distinct from false
     or not exists (select 1 from public.access_requests where user_id = w and invite_code = x)
     or (select raw_app_meta_data ->> 'invite_kind' from auth.users where id = w) <> 'passaparola' then
    raise exception 'TEST FALLITO: 6. chi si registra con il Passaparola non è in attesa';
  end if;
  if (select approved from public.profiles where id = p1) is distinct from true
     or exists (select 1 from public.access_requests where user_id in (adm, p1)) then
    raise exception 'TEST FALLITO: 6. chi si registra con un invito personale non entra subito';
  end if;
  ok := false;
  begin
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
            'test-0016-terzo@example.invalid', json_build_object('invite_code', x)::jsonb, '{}', now(), now());
  exception when raise_exception then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 6. il Passaparola da 2 usi ha accettato una terza registrazione'; end if;
  select id into w_cat from public.categories where user_id = w order by position limit 1;
  if (select count(*) from public.categories where user_id = w) <> 9 then
    raise exception 'TEST FALLITO: 6. l''account in attesa non ha le 9 categorie predefinite';
  end if;
  tests := tests + 1;

  -- =========================================================================
  -- Account in attesa: non legge, non scrive, non carica file
  -- =========================================================================
  perform set_config('request.jwt.claims', json_build_object('sub', w, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 7. Stato e funzioni
  if public.my_access_status() <> 'in_attesa' or public.is_approved() or public.is_admin() then
    raise exception 'TEST FALLITO: 7. stato dell''account in attesa sbagliato';
  end if;
  tests := tests + 1;

  -- 8. Lettura: nessuna riga in nessuna delle 12 tabelle (eppure profilo e 9 categorie esistono)
  foreach t in array owned_tables loop
    execute format('select count(*) from public.%I', t) into n;
    if n <> 0 then raise exception 'TEST FALLITO: 8. l''account in attesa legge % righe di %', n, t; end if;
  end loop;
  select count(*) into n from public.category_summaries();
  if n <> 0 then raise exception 'TEST FALLITO: 8. l''account in attesa legge il riepilogo delle categorie'; end if;
  tests := tests + 1;

  -- 9. Scrittura: inserimenti rifiutati
  n := 0;
  begin insert into public.categories (name, role) values ('Prova', 'sopra');
  exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.groupings (name) values ('Prova');
  exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.occasions (name) values ('Prova');
  exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.outfits default values;
  exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.subgroups (category_id, name) values (w_cat, 'Prova');
  exception when insufficient_privilege then n := n + 1; end;
  begin insert into public.items (category_id, front_path) values (w_cat, w || '/prova/fronte.jpg');
  exception when insufficient_privilege then n := n + 1; end;
  if n <> 6 then raise exception 'TEST FALLITO: 9. l''account in attesa ha inserito righe (% su 6 rifiutate)', n; end if;
  tests := tests + 1;

  -- 10. Modifiche ed eliminazioni: nessuna riga toccata; "approved" non si cambia
  update public.categories set name = 'Presa' where user_id = w;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'TEST FALLITO: 10. l''account in attesa ha modificato le sue categorie'; end if;
  delete from public.categories where user_id = w;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'TEST FALLITO: 10. l''account in attesa ha eliminato le sue categorie'; end if;
  update public.profiles set recent_days = 3 where id = w;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'TEST FALLITO: 10. l''account in attesa ha modificato il profilo'; end if;
  ok := false;
  begin
    update public.profiles set approved = true where id = w;
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 10. l''account in attesa ha provato ad approvarsi senza errore'; end if;
  tests := tests + 1;

  -- 11. File: caricamento nella propria cartella del bucket delle foto rifiutato
  ok := false;
  begin
    insert into storage.objects (bucket_id, name) values ('capi', w || '/prova/fronte.jpg');
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 11. l''account in attesa ha caricato un file'; end if;
  tests := tests + 1;

  -- 12. Notifica: niente finché l'email non è verificata
  if public.claim_request_notification() then
    raise exception 'TEST FALLITO: 12. notifica concessa con l''email non verificata';
  end if;
  tests := tests + 1;

  -- =========================================================================
  -- Limite delle notifiche: 20 al giorno per tutta l'app
  -- =========================================================================
  reset role;
  update auth.users set email_confirmed_at = now() where id = w;
  insert into public.invite_codes (code, kind, max_uses, expires_at, note)
  values ('TESTINVITO16DUMMY', 'passaparola', 50, now() + interval '10 days', 'test 0016, annullato');
  for k in 1..50 loop
    d := gen_random_uuid();
    dummies := dummies || d;
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
    values (d, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
            'test-0016-d' || k || '@example.invalid', now(), '{"invite_code": "TESTINVITO16DUMMY"}', '{}', now(), now());
  end loop;
  update public.access_requests set notified_at = now() where user_id = any (dummies[1:20]);

  -- 13. Con 20 notifiche già concesse oggi: niente; dal giorno dopo sì, una volta sola
  perform set_config('request.jwt.claims', json_build_object('sub', w, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if public.claim_request_notification() then
    raise exception 'TEST FALLITO: 13. superato il limite di 20 notifiche al giorno';
  end if;
  reset role;
  update public.access_requests set notified_at = now() - interval '2 days' where user_id = any (dummies[1:20]);
  set local role authenticated;
  if not public.claim_request_notification() then
    raise exception 'TEST FALLITO: 13. notifica non concessa sotto il limite';
  end if;
  if public.claim_request_notification() then
    raise exception 'TEST FALLITO: 13. seconda notifica per la stessa richiesta';
  end if;
  tests := tests + 1;

  -- =========================================================================
  -- Amministratore: richieste, approvazione con limite dei benvenuti, rifiuto
  -- =========================================================================
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);

  -- 14. Richieste: W sì (email verificata), U no (non verificata)
  if not exists (select 1 from public.list_access_requests() r where r.user_id = w and r.email = 'test-0016-w@example.invalid')
     or exists (select 1 from public.list_access_requests() r where r.user_id = u) then
    raise exception 'TEST FALLITO: 14. elenco delle richieste sbagliato';
  end if;
  -- Elenco inviti: tipo, usi e stato di chi si è registrato
  select * into rec from public.list_invites() i where i.code = x;
  if rec.kind <> 'passaparola' or rec.uses <> 2 or rec.max_uses <> 2
     or not rec.used_by @> jsonb_build_array(jsonb_build_object('email', 'test-0016-w@example.invalid', 'status', 'in_attesa'))
     or not rec.used_by @> jsonb_build_array(jsonb_build_object('email', 'test-0016-u@example.invalid', 'status', 'non_verificato')) then
    raise exception 'TEST FALLITO: 14. elenco degli inviti sbagliato: %', row_to_json(rec);
  end if;
  tests := tests + 1;

  -- 15. Approvazione con 50 benvenuti già concessi oggi: approvato, ma senza email
  reset role;
  update public.access_requests set welcome_sent_at = now() where user_id = any (dummies);
  set local role authenticated;
  select * into rec from public.approve_request(w);
  if rec.email <> 'test-0016-w@example.invalid' or rec.locale is distinct from 'de' or rec.send_welcome then
    raise exception 'TEST FALLITO: 15. approvazione oltre il limite dei benvenuti sbagliata: %', row_to_json(rec);
  end if;
  -- Sotto il limite: benvenuto concesso
  reset role;
  update public.access_requests set welcome_sent_at = now() - interval '2 days' where user_id = any (dummies);
  set local role authenticated;
  select * into rec from public.approve_request(dummies[1]);
  if not rec.send_welcome then raise exception 'TEST FALLITO: 15. benvenuto negato sotto il limite'; end if;
  tests := tests + 1;

  -- 16. Non si approva due volte, né un account con l'email non verificata
  ok := false;
  begin perform public.approve_request(w);
  exception when raise_exception then
    get stacked diagnostics v_hint = pg_exception_hint;
    ok := v_hint = 'richiesta_non_trovata';
  end;
  if not ok then raise exception 'TEST FALLITO: 16. approvato due volte'; end if;
  ok := false;
  begin perform public.approve_request(u);
  exception when raise_exception then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 16. approvato un account con l''email non verificata'; end if;
  tests := tests + 1;

  -- 17. Dopo l'approvazione W vede i suoi dati
  perform set_config('request.jwt.claims', json_build_object('sub', w, 'role', 'authenticated')::text, true);
  if public.my_access_status() <> 'approvato' or (select count(*) from public.categories) <> 9 then
    raise exception 'TEST FALLITO: 17. dopo l''approvazione l''account non vede le sue categorie';
  end if;
  tests := tests + 1;

  -- 18. Rifiuto: elimina U; mai un account approvato, mai se stessi
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.reject_request(u);
  n := 0;
  begin perform public.reject_request(p1); exception when raise_exception then n := n + 1; end;
  begin perform public.reject_request(w); exception when raise_exception then n := n + 1; end;
  begin perform public.reject_request(adm); exception when raise_exception then n := n + 1; end;
  reset role;
  if exists (select 1 from auth.users where id = u) or exists (select 1 from public.access_requests where user_id = u)
     or exists (select 1 from public.categories where user_id = u) then
    raise exception 'TEST FALLITO: 18. il rifiuto non ha eliminato l''account e i suoi dati';
  end if;
  if n <> 3 or (select count(*) from auth.users where id in (p1, w, adm)) <> 3 then
    raise exception 'TEST FALLITO: 18. il rifiuto ha eliminato un account approvato o il proprio';
  end if;
  tests := tests + 1;

  -- 19. "Elimina richiesta" dalla schermata di attesa: solo per sé e solo se in attesa
  perform set_config('request.jwt.claims', json_build_object('sub', dummies[2], 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.withdraw_access_request();
  perform set_config('request.jwt.claims', json_build_object('sub', p1, 'role', 'authenticated')::text, true);
  ok := false;
  begin perform public.withdraw_access_request();
  exception when raise_exception then ok := true;
  end;
  reset role;
  if exists (select 1 from auth.users where id = dummies[2]) then
    raise exception 'TEST FALLITO: 19. "Elimina richiesta" non ha eliminato l''account in attesa';
  end if;
  if not ok or not exists (select 1 from auth.users where id = p1) then
    raise exception 'TEST FALLITO: 19. "Elimina richiesta" ha eliminato un account approvato';
  end if;
  tests := tests + 1;

  -- 20. Un account approvato carica ancora i suoi file (la restrittiva non lo blocca)
  perform set_config('request.jwt.claims', json_build_object('sub', p1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    insert into storage.objects (bucket_id, name) values ('capi', p1 || '/prova/fronte.jpg');
  exception when others then
    raise exception 'TEST FALLITO: 20. un account approvato non carica più file: % %', sqlstate, sqlerrm;
  end;
  tests := tests + 1;

  -- 21. Ogni tabella con policy personali ha la restrittiva; i file solo nel bucket delle foto
  reset role;
  for t in
    select distinct c.relname from pg_policy p
    join pg_class c on c.oid = p.polrelid
    join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'public' and p.polpermissive
  loop
    if not exists (
      select 1 from pg_policy p join pg_class c on c.oid = p.polrelid
      join pg_namespace s on s.oid = c.relnamespace
      where s.nspname = 'public' and c.relname = t and not p.polpermissive and p.polname = 'solo account approvati'
    ) then
      raise exception 'TEST FALLITO: 21. la tabella % non ha la policy "solo account approvati"', t;
    end if;
  end loop;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'foto: solo account approvati'
      and permissive = 'RESTRICTIVE' and qual like '%capi%'
  ) then
    raise exception 'TEST FALLITO: 21. manca la policy restrittiva sui file del bucket delle foto';
  end if;
  tests := tests + 1;

  -- 22. L'amministratore disattiva ancora un invito
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.disable_invite(x);
  reset role;
  if (select revoked_at from public.invite_codes where code = x) is null then
    raise exception 'TEST FALLITO: 22. invito non disattivato';
  end if;
  tests := tests + 1;

  raise exception 'OK: tutti i % test superati. Nessuna modifica salvata: questo messaggio annulla di proposito i dati di prova.', tests;
end;
$$;
