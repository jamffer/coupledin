\ir fixtures.sql

-- Fotos de metas: cada casal só grava, troca e apaga na própria pasta (<couple_id>/arquivo).
SELECT login('a');
INSERT INTO storage.objects (bucket_id, name, owner)
VALUES ('goal_covers', current_setting('test.couple') || '/capa-a.png', person('a'));

SELECT login('c');
DO $$
DECLARE v_rows int;
BEGIN
  UPDATE storage.objects SET owner = person('c') WHERE bucket_id = 'goal_covers'
    AND name LIKE current_setting('test.couple') || '/%';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'C não deveria sobrescrever a capa de A e B';

  DELETE FROM storage.objects WHERE bucket_id = 'goal_covers'
    AND name LIKE current_setting('test.couple') || '/%';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 0, 'C não deveria apagar a capa de A e B';

  BEGIN
    INSERT INTO storage.objects (bucket_id, name)
    VALUES ('goal_covers', current_setting('test.couple') || '/falsa.png');
    ASSERT false, 'C não deveria subir arquivo na pasta de A e B';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO storage.objects (bucket_id, name) VALUES ('goal_covers', 'solta.png');
    ASSERT false, 'arquivo fora de uma pasta de casal não deveria entrar';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  INSERT INTO storage.objects (bucket_id, name)
  VALUES ('goal_covers', get_my_couple_id()::text || '/capa-c.png');
  PERFORM set_config('test.couple_c', get_my_couple_id()::text, false);
END $$;

-- B, par de A, troca e apaga a capa do casal, mas não a move para a pasta de C.
SELECT login('b');
DO $$
DECLARE v_rows int;
BEGIN
  BEGIN
    UPDATE storage.objects SET name = current_setting('test.couple_c') || '/movida.png'
    WHERE bucket_id = 'goal_covers' AND name = current_setting('test.couple') || '/capa-a.png';
    ASSERT false, 'B não deveria mover a capa para a pasta de C';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  UPDATE storage.objects SET owner = person('b')
  WHERE bucket_id = 'goal_covers' AND name = current_setting('test.couple') || '/capa-a.png';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 1, 'B deveria trocar a capa do próprio casal';

  DELETE FROM storage.objects
  WHERE bucket_id = 'goal_covers' AND name = current_setting('test.couple') || '/capa-a.png';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 1, 'B deveria apagar a capa do próprio casal';
END $$;

-- Sem login, ninguém grava.
RESET ROLE;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
DO $$
BEGIN
  BEGIN
    INSERT INTO storage.objects (bucket_id, name)
    VALUES ('goal_covers', current_setting('test.couple') || '/anon.png');
    ASSERT false, 'anon não deveria subir capa';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

-- O bucket só aceita fotos comuns de até 5 MB.
DO $$
BEGIN
  ASSERT (SELECT file_size_limit FROM storage.buckets WHERE id = 'goal_covers') = 5242880,
    'goal_covers deveria limitar a 5 MB';
  ASSERT (SELECT allowed_mime_types FROM storage.buckets WHERE id = 'goal_covers')
    = ARRAY['image/jpeg', 'image/png', 'image/webp'],
    'goal_covers deveria aceitar só JPEG, PNG e WebP';
END $$;
