-- Revisão do QA das Tasks 2 e 3, item 2: lançamentos criados pelas telas antigas
-- (modal, recorrências, importação em /revisar) chegam sem part, owner_id e parcela.
-- O banco preenche na hora, com as mesmas regras do preenchimento de 20261227130000:
-- assim nada se acumula em "Revisar" entre publicar o banco e ligar VITE_ENABLE_COMBINADO,
-- e o app não precisa mandar colunas que o banco real ainda não tem.
--
-- - INSERT sem part e sem owner_id: recorrência copia parte e dono da mãe (do mesmo casal);
--   senão, deriva de type/division/goal_id/descrição. Parcela sai do sufixo "(i/n)".
-- - UPDATE que muda division, type ou goal_id sem mandar part/owner_id: deriva de novo.
-- - Quem manda part (tela nova) sempre vence.
-- - backfill_transaction_parts(): reclassifica o que ficou sem parte. Só service_role.
--   Rodar antes de ligar a chave em produção (Task 6). Idempotente.
-- Rollback: DROP TRIGGER IF EXISTS transactions_derive_part_insert / _update ON public.transactions.

CREATE OR REPLACE FUNCTION public.transaction_installment(
  p_description text,
  OUT installment_index smallint,
  OUT installment_count smallint)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE v text[];
BEGIN
  v := regexp_match(coalesce(p_description, ''), '\((\d{1,3})/(\d{1,3})\)\s*$');
  IF v IS NOT NULL AND v[2]::int >= 2 AND v[1]::int BETWEEN 1 AND v[2]::int THEN
    installment_index := v[1]::smallint;
    installment_count := v[2]::smallint;
  END IF;
END $$;

-- Mesmas regras do preenchimento de 20261227130000 (na dúvida, NULL = "Revisar").
CREATE OR REPLACE FUNCTION public.transaction_legacy_part(
  p_type text,
  p_category text,
  p_description text,
  p_goal_id uuid,
  p_division text,
  p_responsible_in_couple boolean,
  p_is_recurring boolean,
  p_recurrence_parent_id uuid,
  p_is_installment boolean)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_type = 'Entrada' AND p_category = 'Reembolso' THEN NULL
    WHEN p_type = 'Entrada' THEN 'neutral'
    WHEN p_type IS NULL OR p_type NOT IN ('Débito', 'Crédito') THEN NULL
    WHEN coalesce(p_description, '')
         ~* 'pagamento (de )?fatura|pgto\.? fatura|pag\.? fatura|fatura (do )?cart' THEN NULL
    WHEN p_goal_id IS NOT NULL THEN 'goal'
    WHEN p_division = 'Individual' AND p_responsible_in_couple THEN 'personal'
    WHEN p_division = 'Individual' THEN NULL
    WHEN p_division IN ('Conjunta 50/50', 'Proporcional')
      AND (coalesce(p_is_recurring, false) OR p_recurrence_parent_id IS NOT NULL
           OR coalesce(p_is_installment, false)) THEN 'fixed'
    WHEN p_division IN ('Conjunta 50/50', 'Proporcional') THEN 'daily'
    ELSE NULL
  END
$$;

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

-- Nome com "d" antes de "o": roda antes da conferência do dono (transactions_owner_*).
DROP TRIGGER IF EXISTS transactions_derive_part_insert ON public.transactions;
CREATE TRIGGER transactions_derive_part_insert
  BEFORE INSERT ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.derive_transaction_part();

DROP TRIGGER IF EXISTS transactions_derive_part_update ON public.transactions;
CREATE TRIGGER transactions_derive_part_update
  BEFORE UPDATE OF division, type, goal_id ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.derive_transaction_part();

CREATE OR REPLACE FUNCTION public.backfill_transaction_parts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_count integer;
BEGIN
  WITH d AS (
    SELECT
      t.id,
      t.responsible_id,
      i.installment_index AS idx,
      i.installment_count AS cnt,
      public.transaction_legacy_part(
        t.type, t.category, t.description, t.goal_id, t.division,
        EXISTS (SELECT 1 FROM public.profiles p
                WHERE p.id = t.responsible_id AND p.couple_id = t.couple_id),
        t.is_recurring, t.recurrence_parent_id,
        t.installment_count IS NOT NULL OR i.installment_count IS NOT NULL) AS part
    FROM public.transactions t
    CROSS JOIN LATERAL public.transaction_installment(t.description) i
    WHERE t.part IS NULL
  )
  UPDATE public.transactions t
  SET part = d.part,
      owner_id = CASE WHEN d.part = 'personal' THEN d.responsible_id END,
      installment_index = CASE WHEN t.installment_count IS NULL THEN d.idx ELSE t.installment_index END,
      installment_count = CASE WHEN t.installment_count IS NULL THEN d.cnt ELSE t.installment_count END
  FROM d
  WHERE t.id = d.id
    AND (d.part IS NOT NULL OR (t.installment_count IS NULL AND d.cnt IS NOT NULL));
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;

REVOKE EXECUTE ON FUNCTION public.transaction_installment(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.transaction_legacy_part(text, text, text, uuid, text, boolean, boolean, uuid, boolean)
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.derive_transaction_part() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.backfill_transaction_parts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.backfill_transaction_parts() TO service_role;

SELECT public.backfill_transaction_parts();
