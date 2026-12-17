-- Fase 1: importação de extratos e caixa de revisão.
--
-- Linhas importadas ficam em import_items (status 'pending') até alguém do casal
-- revisar. Só ao confirmar elas viram transactions. Assim nenhum item não revisado
-- entra em saldo, fatura, relatórios ou acerto.
-- Itens ignorados continuam guardados para que reimportar o mesmo extrato não
-- os traga de volta.

-- Origem e id externo em transactions (para deduplicar e rastrear importações).
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual', 'import', 'open_finance')),
  ADD COLUMN IF NOT EXISTS external_id text;

CREATE UNIQUE INDEX IF NOT EXISTS transactions_couple_external_id_unique
  ON public.transactions (couple_id, external_id)
  WHERE external_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  target text NOT NULL CHECK (target IN ('account', 'card')),
  card_id uuid REFERENCES public.cards(id) ON DELETE SET NULL,
  item_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.import_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES public.import_batches(id) ON DELETE CASCADE,
  -- Único por casal: a mesma linha de extrato nunca entra duas vezes.
  external_id text NOT NULL,
  date date NOT NULL,
  description text NOT NULL,
  -- Negativo = saída, positivo = entrada (já normalizado para faturas de cartão).
  amount numeric(14, 2) NOT NULL,
  target text NOT NULL CHECK (target IN ('account', 'card')),
  card_id uuid REFERENCES public.cards(id) ON DELETE SET NULL,
  -- Dono da conta/cartão de onde veio a linha: sugestão de "quem pagou".
  responsible_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'ignored')),
  transaction_id uuid REFERENCES public.transactions(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT import_items_couple_external_id_unique UNIQUE (couple_id, external_id)
);

CREATE INDEX IF NOT EXISTS import_items_pending_idx
  ON public.import_items (couple_id, date DESC)
  WHERE status = 'pending';

ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Couple members can view import batches"
  ON public.import_batches FOR SELECT TO authenticated
  USING (couple_id = public.get_my_couple_id());
CREATE POLICY "Couple members can create import batches"
  ON public.import_batches FOR INSERT TO authenticated
  WITH CHECK (couple_id = public.get_my_couple_id() AND created_by = auth.uid());
CREATE POLICY "Couple members can delete import batches"
  ON public.import_batches FOR DELETE TO authenticated
  USING (couple_id = public.get_my_couple_id());

CREATE POLICY "Couple members can view import items"
  ON public.import_items FOR SELECT TO authenticated
  USING (couple_id = public.get_my_couple_id());
CREATE POLICY "Couple members can create import items"
  ON public.import_items FOR INSERT TO authenticated
  WITH CHECK (couple_id = public.get_my_couple_id());
CREATE POLICY "Couple members can update import items"
  ON public.import_items FOR UPDATE TO authenticated
  USING (couple_id = public.get_my_couple_id())
  WITH CHECK (couple_id = public.get_my_couple_id());
CREATE POLICY "Couple members can delete import items"
  ON public.import_items FOR DELETE TO authenticated
  USING (couple_id = public.get_my_couple_id());

GRANT SELECT, INSERT, DELETE ON public.import_batches TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.import_items TO authenticated;

-- Confirma itens revisados de uma vez, de forma atômica.
-- p_items: [{ "id", "category", "division", "type", "responsible_id", "description"? }]
-- Roda com as permissões de quem chama (RLS vale normalmente).
CREATE OR REPLACE FUNCTION public.confirm_import_items(p_items jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_entry jsonb;
  v_item public.import_items;
  v_type text;
  v_responsible uuid;
  v_name text;
  v_closing int;
  v_billing date;
  v_tx_id uuid;
  v_count integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    SELECT * INTO v_item
    FROM public.import_items
    WHERE id = (v_entry->>'id')::uuid AND status = 'pending'
    FOR UPDATE;

    IF NOT FOUND THEN
      CONTINUE; -- já revisado por outra pessoa, ou não pertence ao casal
    END IF;

    v_type := coalesce(v_entry->>'type', 'Débito');
    IF v_type NOT IN ('Entrada', 'Débito', 'Crédito') THEN
      RAISE EXCEPTION 'invalid type %', v_type;
    END IF;

    v_responsible := coalesce((v_entry->>'responsible_id')::uuid, v_item.responsible_id, auth.uid());
    SELECT display_name INTO v_name
    FROM public.profiles
    WHERE id = v_responsible AND couple_id = v_item.couple_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'responsible is not a member of the couple';
    END IF;

    -- Crédito: mês da fatura pelo dia de fechamento do cartão (mesma regra do app:
    -- compra no dia do fechamento ou depois vai para a fatura seguinte).
    v_billing := date_trunc('month', v_item.date)::date;
    IF v_type = 'Crédito' AND v_item.card_id IS NOT NULL THEN
      SELECT closing_day INTO v_closing FROM public.cards WHERE id = v_item.card_id;
      IF v_closing IS NOT NULL AND extract(day FROM v_item.date) >= v_closing THEN
        v_billing := (v_billing + interval '1 month')::date;
      END IF;
    END IF;

    INSERT INTO public.transactions (
      description, amount, date, category, responsible, responsible_id, division, type,
      user_id, couple_id, card_id, billing_date, source, external_id
    ) VALUES (
      coalesce(nullif(trim(v_entry->>'description'), ''), v_item.description),
      CASE WHEN v_type = 'Entrada' THEN abs(v_item.amount) ELSE -abs(v_item.amount) END,
      v_item.date,
      coalesce(nullif(v_entry->>'category', ''), 'Outros'),
      coalesce(v_name, ''),
      v_responsible,
      coalesce(nullif(v_entry->>'division', ''), 'Conjunta 50/50'),
      v_type,
      auth.uid(),
      v_item.couple_id,
      CASE WHEN v_type = 'Crédito' THEN v_item.card_id ELSE NULL END,
      v_billing,
      'import',
      v_item.external_id
    )
    RETURNING id INTO v_tx_id;

    UPDATE public.import_items
    SET status = 'confirmed', transaction_id = v_tx_id, reviewed_by = auth.uid(), reviewed_at = now()
    WHERE id = v_item.id;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.confirm_import_items(jsonb) TO authenticated;
