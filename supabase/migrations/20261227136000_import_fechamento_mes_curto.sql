-- Item 14 da varredura: confirm_import_items tratava cartões que fecham nos dias
-- 29, 30 ou 31 de forma diferente do app em meses curtos (ex.: compra em 28/02 num
-- cartão que fecha dia 30 ficava em fevereiro). Agora o dia de fechamento é limitado
-- ao último dia do mês da compra, a mesma regra de src/lib/billing-engine.ts e do Combinado.
-- Só a função muda; nenhuma tabela ou política.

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
