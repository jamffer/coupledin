-- Conexões do Open Finance (Pluggy) de cada casal.
-- Só o servidor grava, com a chave de serviço, depois de conferir na API da Pluggy que o item
-- foi criado por quem está conectando (clientUserId = id do usuário no Supabase).
-- O casal só lê. Nenhum dado bancário fica aqui: só o id do item, o banco e a situação.
CREATE TABLE public.pluggy_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id uuid NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  connected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  item_id text NOT NULL UNIQUE CHECK (char_length(item_id) BETWEEN 1 AND 100),
  connector_id integer,
  connector_name text CHECK (char_length(connector_name) <= 200),
  -- Situação do item na Pluggy (UPDATED, UPDATING, LOGIN_ERROR, OUTDATED...).
  status text NOT NULL CHECK (char_length(status) BETWEEN 1 AND 50),
  execution_status text CHECK (char_length(execution_status) <= 80),
  error_code text CHECK (char_length(error_code) <= 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX pluggy_items_couple_idx ON public.pluggy_items (couple_id);

ALTER TABLE public.pluggy_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pluggy_items FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pluggy_items TO authenticated;
GRANT ALL ON public.pluggy_items TO service_role;

CREATE POLICY "Couple members can view their bank connections"
  ON public.pluggy_items FOR SELECT TO authenticated
  USING (couple_id = public.get_my_couple_id());
