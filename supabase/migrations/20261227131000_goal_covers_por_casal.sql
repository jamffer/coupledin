-- Fotos de metas: cada casal só grava, troca e apaga na própria pasta (<couple_id>/arquivo).
-- Antes, qualquer pessoa logada podia sobrescrever ou apagar a foto de outro casal.
-- A leitura continua pública (o bucket é público e a URL é sorteada).

DROP POLICY IF EXISTS "Authenticated users can upload goal covers" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update goal covers" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete goal covers" ON storage.objects;
DROP POLICY IF EXISTS "Couples upload own goal covers" ON storage.objects;
DROP POLICY IF EXISTS "Couples update own goal covers" ON storage.objects;
DROP POLICY IF EXISTS "Couples delete own goal covers" ON storage.objects;

CREATE POLICY "Couples upload own goal covers"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'goal_covers'
  AND public.get_my_couple_id() IS NOT NULL
  AND (storage.foldername(name))[1] = public.get_my_couple_id()::text
);

CREATE POLICY "Couples update own goal covers"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'goal_covers'
  AND public.get_my_couple_id() IS NOT NULL
  AND (storage.foldername(name))[1] = public.get_my_couple_id()::text
)
WITH CHECK (
  bucket_id = 'goal_covers'
  AND public.get_my_couple_id() IS NOT NULL
  AND (storage.foldername(name))[1] = public.get_my_couple_id()::text
);

CREATE POLICY "Couples delete own goal covers"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'goal_covers'
  AND public.get_my_couple_id() IS NOT NULL
  AND (storage.foldername(name))[1] = public.get_my_couple_id()::text
);

-- Só fotos comuns, até 5 MB (SVG pode carregar script).
UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'goal_covers';
