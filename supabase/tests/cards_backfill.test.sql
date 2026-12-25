\ir fixtures.sql

-- Cartões antigos (de credit_cards) podem ter ficado sem couple_id. Ao remover as políticas por dono,
-- eles sumiriam da tela. A migration liga cada um ao casal do dono antes de remover as políticas.
RESET ROLE;
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-00000000000d', 'd@example.com');
INSERT INTO public.profiles (id) VALUES (public.person('d')) ON CONFLICT (id) DO NOTHING;
UPDATE public.profiles SET couple_id = NULL WHERE id = public.person('d');

INSERT INTO public.cards (owner_id, couple_id, name, card_type, closing_day, due_day) VALUES
  (public.person('a'), NULL, 'Antigo de A', 'Meu Cartão', 5, 10),
  (public.person('c'), NULL, 'Antigo de C', 'Meu Cartão', 5, 10),
  (public.person('d'), NULL, 'Antigo de D', 'Meu Cartão', 5, 10);

-- Roda de novo a migration, como no banco real que ainda tem esses cartões.
\ir ../migrations/20261227132000_cards_sem_politica_antiga.sql

DO $$
BEGIN
  ASSERT (SELECT couple_id FROM public.cards WHERE name = 'Antigo de A')
         = current_setting('test.couple')::uuid, 'o cartão de A deveria ir para o casal de A e B';
  ASSERT (SELECT couple_id FROM public.cards WHERE name = 'Antigo de C')
         = (SELECT couple_id FROM public.profiles WHERE id = public.person('c')),
         'o cartão de C deveria ir para o casal de C';
  ASSERT (SELECT couple_id FROM public.cards WHERE name = 'Antigo de D') IS NULL,
         'quem não tem casal continua sem casal no cartão';
END $$;

-- B (parceiro de A) passa a ver o cartão antigo de A; C não vê.
SET ROLE authenticated;
SELECT login('b');
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM cards WHERE name = 'Antigo de A') = 1, 'B deveria ver o cartão antigo de A';
  ASSERT (SELECT count(*) FROM cards WHERE name = 'Antigo de C') = 0, 'B não deveria ver o cartão de C';
END $$;

SELECT login('c');
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM cards WHERE name = 'Antigo de A') = 0, 'C não deveria ver o cartão de A';
  ASSERT (SELECT count(*) FROM cards WHERE name = 'Antigo de C') = 1, 'C deveria ver o próprio cartão antigo';
END $$;
RESET ROLE;
