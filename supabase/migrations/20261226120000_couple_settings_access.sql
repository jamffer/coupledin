-- As rendas e a forma de divisão ficam em couples.settings, mas o casal não
-- conseguia ler nem gravar essa coluna: faltavam a permissão e a política.
--
-- O REVOKE vem primeiro porque a política de UPDATE sozinha também liberaria
-- invite_code. create_couple não é afetada (SECURITY DEFINER).
REVOKE INSERT, UPDATE ON public.couples FROM authenticated;
GRANT SELECT (settings), UPDATE (settings) ON public.couples TO authenticated;

CREATE POLICY "Couple members can update their settings"
  ON public.couples FOR UPDATE TO authenticated
  USING (id = public.get_my_couple_id())
  WITH CHECK (id = public.get_my_couple_id());
