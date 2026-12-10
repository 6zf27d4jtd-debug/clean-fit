-- Prova della migrazione 0015_sottogruppi.sql, da incollare ed eseguire nell'SQL Editor di Supabase DOPO la
-- migrazione. NON SALVA NIENTE: tutto sta in un solo blocco che alla fine si annulla da sé con un errore voluto.
--
-- Esito:
--  - "OK: tutti i test superati…" (mostrato come errore, in rosso): è il risultato giusto, ed è proprio quel
--    finto errore ad annullare utenti, categorie, sottogruppi e capi di prova;
--  - "TEST FALLITO: …": qualcosa non va, il messaggio dice cosa. Anche in questo caso non resta niente.
--
-- Crea due utenti di prova (A e B) con un codice d'invito di prova, poi agisce come ciascuno di loro con il ruolo
-- `authenticated` e il loro id nel token (come fa l'app): RLS e permessi valgono come dal telefono.

do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c1 uuid; c2 uuid; c3 uuid; cb uuid;
  s_bianche uuid; s_nere uuid; s_c2 uuid; s_b uuid;
  i1 uuid; i2 uuid; i_b uuid;
  ids uuid[];
  n int;
  ok boolean;
  v_hint text;
  rec record;
  tests int := 0;
begin
  -- -------------------------------------------------------------------------
  -- Preparazione (come amministratore): codice d'invito e due utenti di prova
  -- -------------------------------------------------------------------------
  insert into public.invite_codes (code, max_uses, note) values ('TESTSOTTOGRUPPI15', 2, 'test 0015, annullato');
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values
    (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-0015-a@example.invalid',
     '{"invite_code": "TESTSOTTOGRUPPI15"}', '{}', now(), now()),
    (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-0015-b@example.invalid',
     '{"invite_code": "TESTSOTTOGRUPPI15"}', '{}', now(), now());

  select id into c1 from public.categories where user_id = a order by position limit 1;
  select id into c2 from public.categories where user_id = a order by position offset 1 limit 1;
  select id into c3 from public.categories where user_id = a order by position offset 2 limit 1;
  select id into cb from public.categories where user_id = b order by position limit 1;
  if c3 is null or cb is null then
    raise exception 'TEST FALLITO: preparazione, le categorie predefinite non sono state create';
  end if;

  -- =========================================================================
  -- Utente A
  -- =========================================================================
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1. Creazione
  insert into public.subgroups (category_id, name, position) values (c1, 'Bianche', 0) returning id into s_bianche;
  insert into public.subgroups (category_id, name, position) values (c1, 'Nere', 1) returning id into s_nere;
  insert into public.subgroups (category_id, name, position) values (c2, 'Bianche', 0) returning id into s_c2;
  if (select user_id from public.subgroups where id = s_bianche) <> a then
    raise exception 'TEST FALLITO: 1. il proprietario del sottogruppo non è l''utente collegato';
  end if;
  tests := tests + 1;

  -- 2. Nome ripetuto nella stessa categoria (maiuscole e spazi non contano)
  ok := false;
  begin
    insert into public.subgroups (category_id, name) values (c1, ' bianche ');
  exception when unique_violation then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 2. accettato un nome ripetuto nella stessa categoria'; end if;
  tests := tests + 1;

  -- 3. Nome vuoto o più lungo di 30 caratteri
  ok := false;
  begin
    insert into public.subgroups (category_id, name) values (c1, '   ');
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 3. accettato un nome vuoto'; end if;
  ok := false;
  begin
    insert into public.subgroups (category_id, name) values (c1, repeat('x', 31));
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 3. accettato un nome di 31 caratteri'; end if;
  insert into public.subgroups (category_id, name) values (c1, repeat('y', 30));
  tests := tests + 1;

  -- 4. Limite di 20 per categoria (in c3): il 21° viene rifiutato con il suggerimento 'limite_sottogruppi'
  for k in 1..20 loop
    insert into public.subgroups (category_id, name, position) values (c3, 'S' || k, k);
  end loop;
  ok := false;
  begin
    insert into public.subgroups (category_id, name) values (c3, 'S21');
  exception when raise_exception then
    get stacked diagnostics v_hint = pg_exception_hint;
    ok := v_hint = 'limite_sottogruppi';
  end;
  if not ok then raise exception 'TEST FALLITO: 4. accettato il 21° sottogruppo (o errore senza suggerimento)'; end if;
  tests := tests + 1;

  -- 5. Capo nuovo in un sottogruppo della sua categoria
  insert into public.items (category_id, subgroup_id, front_path)
  values (c1, s_bianche, a || '/prova/fronte.jpg') returning id into i1;
  tests := tests + 1;

  -- 6. Capo nuovo in un sottogruppo di un'altra categoria: rifiutato
  ok := false;
  begin
    insert into public.items (category_id, subgroup_id, front_path) values (c2, s_bianche, a || '/prova2/fronte.jpg');
  exception when foreign_key_violation then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 6. capo accettato in un sottogruppo di un''altra categoria'; end if;
  tests := tests + 1;

  -- 7. Cambio di categoria (update diretto): il sottogruppo si svuota prima del controllo, niente errore
  update public.items set category_id = c2 where id = i1;
  select * into rec from public.items where id = i1;
  if rec.category_id <> c2 or rec.subgroup_id is not null then
    raise exception 'TEST FALLITO: 7. cambiando categoria il sottogruppo non si è svuotato';
  end if;
  tests := tests + 1;

  -- 8. update_item a 6 parametri: categoria e sottogruppo insieme; sottogruppo di un'altra categoria rifiutato
  perform public.update_item(i1, c1, 'bianco', '', '{}'::uuid[], s_nere);
  select * into rec from public.items where id = i1;
  if rec.category_id <> c1 or rec.subgroup_id is distinct from s_nere then
    raise exception 'TEST FALLITO: 8. update_item a 6 parametri non ha salvato categoria e sottogruppo';
  end if;
  ok := false;
  begin
    perform public.update_item(i1, c2, 'bianco', '', '{}'::uuid[], s_nere);
  exception when foreign_key_violation then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 8. update_item ha accettato un sottogruppo di un''altra categoria'; end if;
  -- Stessa categoria, sottogruppo vuoto: il capo esce dal sottogruppo
  perform public.update_item(i1, c1, 'bianco', '', '{}'::uuid[], null);
  if (select subgroup_id from public.items where id = i1) is not null then
    raise exception 'TEST FALLITO: 8. update_item non ha tolto il sottogruppo';
  end if;
  tests := tests + 1;

  -- 9. update_item a 5 parametri (app già pubblicata): cambiando categoria il sottogruppo si svuota
  update public.items set subgroup_id = s_nere where id = i1;
  perform public.update_item(i1, c2, 'bianco', '', '{}'::uuid[]);
  select * into rec from public.items where id = i1;
  if rec.category_id <> c2 or rec.subgroup_id is not null then
    raise exception 'TEST FALLITO: 9. update_item a 5 parametri non ha svuotato il sottogruppo';
  end if;
  -- Senza cambiare categoria il sottogruppo resta
  update public.items set category_id = c1, subgroup_id = s_nere where id = i1;
  perform public.update_item(i1, c1, 'nero', '', '{}'::uuid[]);
  if (select subgroup_id from public.items where id = i1) is distinct from s_nere then
    raise exception 'TEST FALLITO: 9. update_item a 5 parametri ha tolto il sottogruppo senza cambio di categoria';
  end if;
  tests := tests + 1;

  -- 10. Eliminazione del sottogruppo: si svuota SOLO subgroup_id, il capo resta con categoria e proprietario
  delete from public.subgroups where id = s_nere;
  select * into rec from public.items where id = i1;
  if not found then
    raise exception 'TEST FALLITO: 10. eliminando il sottogruppo è sparito anche il capo';
  end if;
  if rec.subgroup_id is not null or rec.category_id is distinct from c1 or rec.user_id is distinct from a then
    raise exception 'TEST FALLITO: 10. eliminando il sottogruppo sono cambiati categoria o proprietario del capo';
  end if;
  tests := tests + 1;

  -- 11. Elimina categoria e sposta i capi, con capi dentro un sottogruppo della categoria eliminata
  update public.items set subgroup_id = s_bianche where id = i1;
  insert into public.items (category_id, subgroup_id, front_path)
  values (c1, s_bianche, a || '/prova3/fronte.jpg') returning id into i2;
  perform public.delete_category(c1, c2);
  if exists (select 1 from public.categories where id = c1) then
    raise exception 'TEST FALLITO: 11. la categoria non è stata eliminata';
  end if;
  if exists (select 1 from public.subgroups where category_id = c1) then
    raise exception 'TEST FALLITO: 11. i sottogruppi della categoria eliminata sono rimasti';
  end if;
  select count(*) into n from public.items
  where id in (i1, i2) and category_id = c2 and subgroup_id is null and user_id = a;
  if n <> 2 then
    raise exception 'TEST FALLITO: 11. i capi non sono stati spostati senza sottogruppo';
  end if;
  tests := tests + 1;

  -- 12. Riordino
  select array_agg(id order by position desc) into ids from public.subgroups where category_id = c3;
  perform public.reorder_subgroups(c3, ids);
  if (select array_agg(id order by position) from public.subgroups where category_id = c3) <> ids then
    raise exception 'TEST FALLITO: 12. il riordino non ha salvato il nuovo ordine';
  end if;
  tests := tests + 1;

  -- 13. Dal browser non si cambiano categoria né proprietario di un sottogruppo; il nome sì
  ok := false;
  begin
    update public.subgroups set category_id = c3 where id = s_c2;
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 13. permesso il cambio di categoria di un sottogruppo'; end if;
  ok := false;
  begin
    update public.subgroups set user_id = b where id = s_c2;
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 13. permesso il cambio di proprietario di un sottogruppo'; end if;
  update public.subgroups set name = 'Chiare' where id = s_c2;
  tests := tests + 1;

  -- =========================================================================
  -- Utente B: non vede e non tocca niente di A
  -- =========================================================================
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 14. Lettura, modifica ed eliminazione dei sottogruppi di A
  select count(*) into n from public.subgroups where user_id = a;
  if n <> 0 then raise exception 'TEST FALLITO: 14. B vede i sottogruppi di A'; end if;
  update public.subgroups set name = 'Presa' where user_id = a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'TEST FALLITO: 14. B ha rinominato sottogruppi di A'; end if;
  delete from public.subgroups where user_id = a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'TEST FALLITO: 14. B ha eliminato sottogruppi di A'; end if;
  -- Riordino con l'ordine al contrario: per B non c'è niente da riordinare (controllato al punto 17)
  perform public.reorder_subgroups(c3, array(select x from unnest(ids) with ordinality as t(x, o) order by o desc));
  tests := tests + 1;

  -- 15. Sottogruppo nella categoria di A, o intestato ad A: rifiutato
  ok := false;
  begin
    insert into public.subgroups (category_id, name) values (c2, 'Intrusa');
  exception when foreign_key_violation then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 15. B ha creato un sottogruppo nella categoria di A'; end if;
  ok := false;
  begin
    insert into public.subgroups (user_id, category_id, name) values (a, c2, 'Intrusa');
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 15. B ha creato un sottogruppo intestato ad A'; end if;
  tests := tests + 1;

  -- 16. Capo di B in un sottogruppo di A: rifiutato (anche spostando un capo esistente)
  insert into public.subgroups (category_id, name) values (cb, 'Mie') returning id into s_b;
  insert into public.items (category_id, subgroup_id, front_path)
  values (cb, s_b, b || '/prova/fronte.jpg') returning id into i_b;
  ok := false;
  begin
    update public.items set subgroup_id = s_c2 where id = i_b;
  exception when foreign_key_violation then ok := true;
  end;
  if not ok then raise exception 'TEST FALLITO: 16. capo di B messo in un sottogruppo di A'; end if;
  tests := tests + 1;

  -- 17. Elimina account (come dall'app): spariscono anche sottogruppi e capi di B
  perform public.start_account_deletion();
  perform public.delete_account();

  reset role;
  perform set_config('request.jwt.claims', '', true);
  if exists (select 1 from auth.users where id = b)
     or exists (select 1 from public.subgroups where user_id = b)
     or exists (select 1 from public.items where user_id = b)
     or exists (select 1 from public.categories where user_id = b) then
    raise exception 'TEST FALLITO: 17. eliminando l''account di B sono rimasti dei dati';
  end if;
  if not exists (select 1 from public.subgroups where id = s_c2) then
    raise exception 'TEST FALLITO: 17. eliminando l''account di B sono spariti dati di A';
  end if;
  if (select array_agg(id order by position) from public.subgroups where category_id = c3) <> ids then
    raise exception 'TEST FALLITO: 14. B ha cambiato l''ordine dei sottogruppi di A';
  end if;
  tests := tests + 1;

  -- 18. Account con capi dentro sottogruppi, eliminato direttamente: niente resta
  update public.items set subgroup_id = s_c2 where id = i1;
  delete from auth.users where id = a;
  if exists (select 1 from public.subgroups where user_id = a) or exists (select 1 from public.items where user_id = a) then
    raise exception 'TEST FALLITO: 18. eliminando l''account di A sono rimasti dei dati';
  end if;
  tests := tests + 1;

  raise exception 'OK: tutti i % test superati. Nessuna modifica salvata: questo messaggio annulla di proposito i dati di prova.', tests;
end;
$$;
