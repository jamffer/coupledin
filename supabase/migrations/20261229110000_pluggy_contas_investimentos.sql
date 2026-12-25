-- Open Finance (Pluggy), parte 1: contas, saldos e investimentos lidos da Pluggy.
-- Só o servidor grava, com a chave de serviço, depois de reler tudo na API da Pluggy.
-- O casal só lê (RLS). Não guardamos nome, CPF nem número completo da conta: só os 4 últimos dígitos.
-- Cada linha pertence ao mesmo casal da conexão (chave estrangeira composta com pluggy_items).

ALTER TABLE public.pluggy_items
  ADD COLUMN IF NOT EXISTS data_synced_at timestamptz;

-- Alvo da chave composta: (item_id, couple_id) é único porque item_id já é único.
ALTER TABLE public.pluggy_items
  ADD CONSTRAINT pluggy_items_item_couple_key UNIQUE (item_id, couple_id);

CREATE TABLE public.pluggy_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  item_id text NOT NULL,
  account_id text NOT NULL UNIQUE CHECK (char_length(account_id) BETWEEN 1 AND 100),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  -- BANK ou CREDIT; subtipo CHECKING_ACCOUNT, SAVINGS_ACCOUNT ou CREDIT_CARD.
  type text NOT NULL CHECK (char_length(type) BETWEEN 1 AND 20),
  subtype text CHECK (char_length(subtype) <= 40),
  name text NOT NULL CHECK (char_length(name) <= 200),
  number_last4 text CHECK (number_last4 ~ '^[0-9]{1,4}$'),
  balance numeric(16, 2) NOT NULL,
  currency_code text NOT NULL DEFAULT 'BRL' CHECK (char_length(currency_code) <= 3),
  -- Só cartões: limite, disponível e datas da fatura atual informadas pelo banco.
  credit_limit numeric(16, 2),
  available_credit_limit numeric(16, 2),
  bill_close_date date,
  bill_due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pluggy_accounts_item_couple_fkey FOREIGN KEY (item_id, couple_id)
    REFERENCES public.pluggy_items (item_id, couple_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX pluggy_accounts_couple_idx ON public.pluggy_accounts (couple_id);
CREATE INDEX pluggy_accounts_item_idx ON public.pluggy_accounts (item_id);

CREATE TABLE public.pluggy_investments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  item_id text NOT NULL,
  investment_id text NOT NULL UNIQUE CHECK (char_length(investment_id) BETWEEN 1 AND 100),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(name) <= 200),
  code text CHECK (char_length(code) <= 40),
  -- MUTUAL_FUND, SECURITY, EQUITY, COE, FIXED_INCOME, ETF ou OTHER.
  type text NOT NULL CHECK (char_length(type) BETWEEN 1 AND 30),
  subtype text CHECK (char_length(subtype) <= 40),
  balance numeric(16, 2) NOT NULL,
  amount_original numeric(16, 2),
  amount_profit numeric(16, 2),
  currency_code text NOT NULL DEFAULT 'BRL' CHECK (char_length(currency_code) <= 3),
  status text CHECK (char_length(status) <= 30),
  due_date date,
  institution text CHECK (char_length(institution) <= 200),
  rate numeric(12, 6),
  rate_type text CHECK (char_length(rate_type) <= 40),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pluggy_investments_item_couple_fkey FOREIGN KEY (item_id, couple_id)
    REFERENCES public.pluggy_items (item_id, couple_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX pluggy_investments_couple_idx ON public.pluggy_investments (couple_id);
CREATE INDEX pluggy_investments_item_idx ON public.pluggy_investments (item_id);

ALTER TABLE public.pluggy_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pluggy_investments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pluggy_accounts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.pluggy_investments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pluggy_accounts TO authenticated;
GRANT SELECT ON public.pluggy_investments TO authenticated;
GRANT ALL ON public.pluggy_accounts TO service_role;
GRANT ALL ON public.pluggy_investments TO service_role;

CREATE POLICY "Couple members can view their bank accounts"
  ON public.pluggy_accounts FOR SELECT TO authenticated
  USING (couple_id = public.get_my_couple_id());

CREATE POLICY "Couple members can view their bank investments"
  ON public.pluggy_investments FOR SELECT TO authenticated
  USING (couple_id = public.get_my_couple_id());
