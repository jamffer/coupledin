-- Lançamentos da Pluggy na fila "Revisar" (import_items). Nada conta antes de alguém do
-- casal confirmar; o external_id 'pluggy:<id>' impede duplicata (índices únicos já existentes).
-- - import_items.pluggy_account_id: de qual conta/cartão do banco veio a linha.
-- - import_items.hint: dica do banco (pagamento de fatura, transferência entre contas próprias,
--   investimento) para a tela sugerir "não é gasto" (regra R10).
-- - pluggy_accounts.card_id: cartão do app ligado ao cartão do banco (para o mês da fatura, R9).
-- - link_pluggy_card: o casal liga o cartão do banco ao cartão do app (só o próprio casal).
-- - confirm_import_items: origem 'open_finance', recusa compra de cartão do banco sem cartão ligado
--   e recusa entrada no cartão (pagamento da fatura ou estorno, de qualquer origem): só ignorar,
--   até existir o estorno de verdade (R10, R11).

ALTER TABLE public.import_items
  ADD COLUMN IF NOT EXISTS pluggy_account_id text,
  ADD COLUMN IF NOT EXISTS hint text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'import_items_hint_check') THEN
    ALTER TABLE public.import_items ADD CONSTRAINT import_items_hint_check
      CHECK (hint IS NULL OR hint IN ('bill_payment', 'own_transfer', 'investment'));
  END IF;
END $$;

ALTER TABLE public.pluggy_accounts
  ADD COLUMN IF NOT EXISTS card_id uuid REFERENCES public.cards(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.link_pluggy_card(p_account_id uuid, p_card_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_couple uuid := public.get_my_couple_id();
  v_account public.pluggy_accounts;
BEGIN
  IF auth.uid() IS NULL OR v_couple IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT * INTO v_account FROM public.pluggy_accounts
  WHERE id = p_account_id AND couple_id = v_couple
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conta do banco não encontrada.';
  END IF;
  IF v_account.type <> 'CREDIT' THEN
    RAISE EXCEPTION 'Só um cartão de crédito do banco pode ser ligado a um cartão do app.';
  END IF;
  IF p_card_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.cards WHERE id = p_card_id AND couple_id = v_couple) THEN
    RAISE EXCEPTION 'Cartão não encontrado.';
  END IF;

  UPDATE public.pluggy_accounts SET card_id = p_card_id, updated_at = now() WHERE id = v_account.id;

  -- Os itens ainda pendentes desse cartão do banco passam a usar o cartão do app.
  UPDATE public.import_items
  SET card_id = p_card_id
  WHERE couple_id = v_couple
    AND status = 'pending'
    AND pluggy_account_id = v_account.account_id;
END;
$$;

REVOKE ALL ON FUNCTION public.link_pluggy_card(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_pluggy_card(uuid, uuid) TO authenticated;

-- Mesma função de 20261227136000, com duas mudanças marcadas (Open Finance).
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

    -- Entrada no cartão é pagamento da fatura ou estorno: como gasto, contaria a fatura duas
    -- vezes (R10) ou o estorno como compra (R11). Fica na fila para ignorar.
    IF v_item.target = 'card' AND v_item.amount > 0 THEN
      RAISE EXCEPTION 'Pagamento de fatura ou estorno no cartão não vira lançamento: ignore na fila.';
    END IF;

    -- Open Finance: compra de cartão do banco precisa do cartão do app (fechamento e fatura).
    IF v_type = 'Crédito' AND v_item.pluggy_account_id IS NOT NULL AND v_item.card_id IS NULL THEN
      RAISE EXCEPTION 'Ligue o cartão do banco a um cartão do app antes de confirmar.';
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
      -- Fechamento nos dias 29, 30 ou 31 vale como o último dia em meses curtos.
      IF v_closing IS NOT NULL AND extract(day FROM v_item.date) >= least(
        v_closing,
        extract(day FROM (date_trunc('month', v_item.date) + interval '1 month - 1 day'))::int
      ) THEN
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
      -- Open Finance: lançamentos vindos da Pluggy ficam com a origem própria.
      CASE WHEN v_item.external_id LIKE 'pluggy:%' THEN 'open_finance' ELSE 'import' END,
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
