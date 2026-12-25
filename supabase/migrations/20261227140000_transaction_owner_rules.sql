-- Revisão do QA das Tasks 2 e 3, item 1: dono do gasto pessoal.
--
-- - part = 'personal' exige owner_id de um membro do casal.
-- - Outras partes (e lançamento sem parte) não guardam dono: owner_id vira NULL.
-- - Perfil apagado (ON DELETE SET NULL): o gasto pessoal volta para "Revisar" (part NULL),
--   sem travar a exclusão.
-- Lançamentos do fluxo antigo (part e owner_id nulos) passam sem mudança.
-- Rollback: DROP TRIGGER IF EXISTS transactions_owner_insert / transactions_owner_update.

CREATE OR REPLACE FUNCTION public.check_transaction_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Vindo do ON DELETE SET NULL de profiles (gatilho dentro de gatilho).
  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1
     AND OLD.owner_id IS NOT NULL AND NEW.owner_id IS NULL THEN
    IF NEW.part = 'personal' THEN
      NEW.part := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.part IS DISTINCT FROM 'personal' THEN
    NEW.owner_id := NULL;
    RETURN NEW;
  END IF;

  IF NEW.owner_id IS NULL THEN
    RAISE EXCEPTION 'personal needs owner' USING ERRCODE = 'check_violation';
  END IF;

  -- Só confere o casal quando algo relevante muda: editar outro campo de um gasto
  -- antigo não quebra se o dono saiu do casal depois.
  IF TG_OP = 'INSERT'
     OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
     OR NEW.couple_id IS DISTINCT FROM OLD.couple_id
     OR NEW.part IS DISTINCT FROM OLD.part THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = NEW.owner_id AND p.couple_id = NEW.couple_id
    ) THEN
      RAISE EXCEPTION 'owner must belong to the couple' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.check_transaction_owner() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS transactions_owner_insert ON public.transactions;
CREATE TRIGGER transactions_owner_insert
  BEFORE INSERT ON public.transactions
  FOR EACH ROW
  WHEN (NEW.part IS NOT NULL OR NEW.owner_id IS NOT NULL)
  EXECUTE FUNCTION public.check_transaction_owner();

DROP TRIGGER IF EXISTS transactions_owner_update ON public.transactions;
CREATE TRIGGER transactions_owner_update
  BEFORE UPDATE OF part, owner_id, couple_id ON public.transactions
  FOR EACH ROW
  WHEN (NEW.part IS NOT NULL OR NEW.owner_id IS NOT NULL OR OLD.owner_id IS NOT NULL)
  EXECUTE FUNCTION public.check_transaction_owner();
