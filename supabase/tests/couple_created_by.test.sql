\ir fixtures.sql

-- R22 (decisão 3 do CEO): quem criou o espaço fica com o arredondamento.
SELECT login('a');
DO $$
BEGIN
  ASSERT (SELECT created_by FROM couples WHERE id = get_my_couple_id()) = person('a'),
    'create_couple deveria gravar A como quem criou';
END $$;

SELECT login('b');
DO $$
DECLARE v_rows int;
BEGIN
  ASSERT (SELECT created_by FROM couples WHERE id = get_my_couple_id()) = person('a'),
    'B deveria ler que A criou o espaço';
  BEGIN
    UPDATE couples SET created_by = person('b') WHERE id = get_my_couple_id();
    ASSERT false, 'B não deveria alterar created_by';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  -- settings continua liberado, created_by não.
  UPDATE couples SET settings = '{}' WHERE id = get_my_couple_id();
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  ASSERT v_rows = 1, 'B deveria continuar alterando settings';
END $$;

SELECT login('a');
DO $$
BEGIN
  BEGIN
    UPDATE couples SET created_by = person('a') WHERE id = get_my_couple_id();
    ASSERT false, 'nem quem criou deveria alterar created_by';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT login('c');
DO $$
BEGIN
  ASSERT (SELECT created_by FROM couples WHERE id = get_my_couple_id()) = person('c'),
    'C deveria ler o próprio casal';
  ASSERT (SELECT count(*) FROM couples WHERE id = current_setting('test.couple')::uuid) = 0,
    'C não deveria ver o casal de A e B';
  ASSERT (SELECT count(*) FROM couples WHERE created_by = person('a')) = 0,
    'C não deveria achar o casal de A pelo created_by';
END $$;

RESET ROLE;
-- Sem login, nenhum casal aparece (sem política para anon).
SET ROLE anon;
DO $$
DECLARE v_count int;
BEGIN
  BEGIN
    SELECT count(*) INTO v_count FROM public.couples WHERE created_by IS NOT NULL;
    ASSERT v_count = 0, 'anon não deveria ver casais, viu ' || v_count;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

-- Casais que já existiam: o membro com o perfil mais antigo.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-00000000000d', 'd@example.com'),
  ('00000000-0000-0000-0000-00000000000e', 'e@example.com');
UPDATE profiles SET created_at = '2026-01-01' WHERE id = person('e');
UPDATE profiles SET created_at = '2026-03-01' WHERE id = person('d');
INSERT INTO couples (id, name, invite_code, created_by)
VALUES ('20000000-0000-0000-0000-000000000001', 'Antigo', 'ANTIGO01', NULL);
ALTER TABLE profiles DISABLE TRIGGER USER;
UPDATE profiles SET couple_id = '20000000-0000-0000-0000-000000000001' WHERE id IN (person('d'), person('e'));
ALTER TABLE profiles ENABLE TRIGGER USER;
INSERT INTO couples (id, name, invite_code, created_by)
VALUES ('20000000-0000-0000-0000-000000000002', 'Vazio', 'VAZIO001', NULL);

\ir ../migrations/20261227110000_couple_created_by.sql

DO $$
BEGIN
  ASSERT (SELECT created_by FROM couples WHERE id = '20000000-0000-0000-0000-000000000001') = person('e'),
    'casal antigo: deveria ser o perfil mais antigo (E)';
  ASSERT (SELECT created_by FROM couples WHERE id = '20000000-0000-0000-0000-000000000002') IS NULL,
    'casal sem membros fica sem created_by';
  ASSERT (SELECT created_by FROM couples WHERE id = current_setting('test.couple')::uuid) = person('a'),
    'rodar de novo não deveria mudar quem já tinha created_by';
END $$;
