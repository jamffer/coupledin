-- O Combinado, Task 3: parte e dono de cada lançamento, e parcelas.
--
-- part: em qual das quatro partes o gasto entra (R3). NULL = vai para "Revisar".
-- owner_id: de quem é o gasto quando part = 'personal' (E5). Precisa ser do casal.
-- installment_index/count: parcela "i de n" (R14), antes só no texto "(i/n)".
-- Colunas opcionais: as telas antigas continuam funcionando sem elas.
-- Pode rodar de novo sem mudar nada (o preenchimento só toca part nulo).

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS part text
    CHECK (part IN ('fixed', 'daily', 'personal', 'goal', 'neutral')),
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS installment_index smallint,
  ADD COLUMN IF NOT EXISTS installment_count smallint;

ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_installment_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_installment_check CHECK (
  (installment_index IS NULL) = (installment_count IS NULL)
  AND (installment_index IS NULL OR installment_index BETWEEN 1 AND installment_count)
);

-- Dono precisa ser membro do mesmo casal do lançamento.
-- SECURITY DEFINER para enxergar o perfil mesmo com a RLS de profiles.
CREATE OR REPLACE FUNCTION public.check_transaction_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = NEW.owner_id AND p.couple_id = NEW.couple_id
  ) THEN
    RAISE EXCEPTION 'owner must belong to the couple' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.check_transaction_owner() FROM PUBLIC, anon, authenticated;

-- Só confere quando o dono é escolhido ou o lançamento muda de casal: editar outros
-- campos de um gasto antigo não quebra se o dono saiu do casal depois.
DROP TRIGGER IF EXISTS transactions_owner_insert ON public.transactions;
CREATE TRIGGER transactions_owner_insert
  BEFORE INSERT ON public.transactions
  FOR EACH ROW
  WHEN (NEW.owner_id IS NOT NULL)
  EXECUTE FUNCTION public.check_transaction_owner();

DROP TRIGGER IF EXISTS transactions_owner_update ON public.transactions;
CREATE TRIGGER transactions_owner_update
  BEFORE UPDATE OF owner_id, couple_id ON public.transactions
  FOR EACH ROW
  WHEN (NEW.owner_id IS NOT NULL
        AND (NEW.owner_id IS DISTINCT FROM OLD.owner_id
             OR NEW.couple_id IS DISTINCT FROM OLD.couple_id))
  EXECUTE FUNCTION public.check_transaction_owner();

-- Preenchimento dos lançamentos antigos (revisão do QA, item 4).
-- Na dúvida fica NULL e aparece em "Revisar" (R10).
WITH legacy AS (
  SELECT
    t.id,
    (regexp_match(t.description, '\((\d{1,3})/(\d{1,3})\)\s*$')) AS inst,
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = t.responsible_id AND p.couple_id = t.couple_id
    ) AS responsible_in_couple
  FROM public.transactions t
  WHERE t.part IS NULL
),
classified AS (
  SELECT
    t.id,
    t.responsible_id,
    CASE
      WHEN l.inst IS NOT NULL
        AND l.inst[2]::int >= 2
        AND l.inst[1]::int BETWEEN 1 AND l.inst[2]::int
      THEN true ELSE false
    END AS is_installment,
    l.inst,
    l.responsible_in_couple,
    t.type, t.category, t.description, t.goal_id, t.division,
    t.is_recurring, t.recurrence_parent_id
  FROM public.transactions t
  JOIN legacy l USING (id)
),
decided AS (
  SELECT
    c.*,
    CASE
      -- Reembolso reduz o gasto original (R11): alguém precisa ligar os dois.
      WHEN c.type = 'Entrada' AND c.category = 'Reembolso' THEN NULL
      WHEN c.type = 'Entrada' THEN 'neutral'
      WHEN c.type NOT IN ('Débito', 'Crédito') THEN NULL
      -- Pagamento de fatura não tem marca própria em transactions: não dá para ter certeza.
      WHEN c.description ~* 'pagamento (de )?fatura|pgto\.? fatura|pag\.? fatura|fatura (do )?cart'
        THEN NULL
      WHEN c.goal_id IS NOT NULL THEN 'goal'
      WHEN c.division = 'Individual' AND c.responsible_in_couple THEN 'personal'
      WHEN c.division = 'Individual' THEN NULL
      WHEN c.division IN ('Conjunta 50/50', 'Proporcional')
        AND (c.is_recurring OR c.recurrence_parent_id IS NOT NULL OR c.is_installment)
        THEN 'fixed'
      WHEN c.division IN ('Conjunta 50/50', 'Proporcional') THEN 'daily'
      ELSE NULL
    END AS new_part
  FROM classified c
)
UPDATE public.transactions t
SET part = d.new_part,
    owner_id = CASE WHEN d.new_part = 'personal' THEN coalesce(t.owner_id, d.responsible_id)
                    ELSE t.owner_id END,
    installment_index = CASE WHEN d.is_installment AND t.installment_count IS NULL
                             THEN d.inst[1]::smallint ELSE t.installment_index END,
    installment_count = CASE WHEN d.is_installment AND t.installment_count IS NULL
                             THEN d.inst[2]::smallint ELSE t.installment_count END
FROM decided d
WHERE t.id = d.id
  AND (d.new_part IS NOT NULL OR (d.is_installment AND t.installment_count IS NULL));
