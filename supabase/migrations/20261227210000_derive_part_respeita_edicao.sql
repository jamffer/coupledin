-- QA do PR #10, ressalva 1: ao editar type ou division sem mandar part/owner_id novos,
-- derive_transaction_part() reclassificava pelas regras antigas. Isso trocava o dono de um
-- gasto pessoal pago pelo parceiro (E5) e rebaixava uma conta fixa avulsa para o Dia a dia (R7).
-- Agora, no UPDATE, a classificação anterior é mantida enquanto continuar válida:
-- - pessoal continua pessoal, com o mesmo dono, se a divisão seguir "Individual";
-- - conta fixa ou dia a dia continua igual, se a divisão seguir sendo do casal.
-- O resto não muda: INSERT, parte enviada pela tela (sempre vence) e mudanças que tornam a
-- classificação inválida (ex.: do casal para Individual) continuam derivando de novo.
-- Rollback: reaplicar a função de 20261227150000.

CREATE OR REPLACE FUNCTION public.derive_transaction_part()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inst record;
  v_part text;
  v_owner uuid;
  v_member boolean;
BEGIN
  SELECT * INTO v_inst FROM public.transaction_installment(NEW.description);

  IF TG_OP = 'INSERT' THEN
    IF NEW.installment_index IS NULL AND NEW.installment_count IS NULL THEN
      NEW.installment_index := v_inst.installment_index;
      NEW.installment_count := v_inst.installment_count;
    END IF;
    IF NEW.part IS NOT NULL OR NEW.owner_id IS NOT NULL THEN
      RETURN NEW;
    END IF;
    IF NEW.recurrence_parent_id IS NOT NULL THEN
      SELECT t.part, t.owner_id INTO v_part, v_owner
      FROM public.transactions t
      WHERE t.id = NEW.recurrence_parent_id AND t.couple_id = NEW.couple_id;
      IF v_part = 'personal' AND NOT EXISTS (
        SELECT 1 FROM public.profiles p WHERE p.id = v_owner AND p.couple_id = NEW.couple_id
      ) THEN
        v_part := NULL;
      END IF;
    END IF;
  ELSE
    IF NEW.part IS DISTINCT FROM OLD.part OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
      RETURN NEW;
    END IF;
    IF NEW.division IS NOT DISTINCT FROM OLD.division
       AND NEW.type IS NOT DISTINCT FROM OLD.type
       AND NEW.goal_id IS NOT DISTINCT FROM OLD.goal_id THEN
      RETURN NEW;
    END IF;
    -- Classificação anterior ainda válida: mantém parte e dono escolhidos.
    IF NEW.type IN ('Débito', 'Crédito') AND NEW.goal_id IS NULL THEN
      IF OLD.part = 'personal' AND OLD.owner_id IS NOT NULL
         AND NEW.division = 'Individual' THEN
        RETURN NEW;
      END IF;
      IF OLD.part IN ('fixed', 'daily')
         AND OLD.division IN ('Conjunta 50/50', 'Proporcional')
         AND NEW.division IN ('Conjunta 50/50', 'Proporcional') THEN
        RETURN NEW;
      END IF;
    END IF;
  END IF;

  IF v_part IS NULL THEN
    v_member := EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = NEW.responsible_id AND p.couple_id = NEW.couple_id
    );
    v_part := public.transaction_legacy_part(
      NEW.type, NEW.category, NEW.description, NEW.goal_id, NEW.division, v_member,
      NEW.is_recurring, NEW.recurrence_parent_id,
      NEW.installment_count IS NOT NULL OR v_inst.installment_count IS NOT NULL);
    v_owner := NEW.responsible_id;
  END IF;

  NEW.part := v_part;
  NEW.owner_id := CASE WHEN v_part = 'personal' THEN v_owner END;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.derive_transaction_part() FROM PUBLIC, anon, authenticated;
