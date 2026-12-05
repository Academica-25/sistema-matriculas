DROP POLICY IF EXISTS "practica plantillas lee" ON public.plantillas;
DROP POLICY IF EXISTS "practica plantillas crea" ON public.plantillas;
DROP POLICY IF EXISTS "practica plantillas actualiza" ON public.plantillas;
DROP POLICY IF EXISTS "practica matriculas lee" ON public.matriculas;
DROP POLICY IF EXISTS "practica matriculas crea" ON public.matriculas;
DROP POLICY IF EXISTS "practica matriculas edita" ON public.matriculas;
DROP POLICY IF EXISTS "practica matriculas borra" ON public.matriculas;
DROP POLICY IF EXISTS "practica archivos lee" ON storage.objects;
DROP POLICY IF EXISTS "practica archivos sube" ON storage.objects;
REVOKE ALL ON public.plantillas FROM anon;
REVOKE ALL ON public.matriculas FROM anon;

DROP POLICY IF EXISTS "staff lee plantillas" ON public.plantillas;
DROP POLICY IF EXISTS "staff actualiza plantillas" ON public.plantillas;
CREATE POLICY "dueño lee plantillas" ON public.plantillas FOR SELECT TO authenticated USING (created_by = auth.uid());
CREATE POLICY "dueño actualiza plantillas" ON public.plantillas FOR UPDATE TO authenticated USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "staff lee matriculas" ON public.matriculas;
DROP POLICY IF EXISTS "staff edita matriculas" ON public.matriculas;
DROP POLICY IF EXISTS "staff borra matriculas" ON public.matriculas;
CREATE POLICY "dueño lee matriculas" ON public.matriculas FOR SELECT TO authenticated USING (created_by = auth.uid());
CREATE POLICY "dueño edita matriculas" ON public.matriculas FOR UPDATE TO authenticated USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
CREATE POLICY "dueño borra matriculas" ON public.matriculas FOR DELETE TO authenticated USING (created_by = auth.uid());

DROP POLICY IF EXISTS "staff lee archivos plantillas" ON storage.objects;
DROP POLICY IF EXISTS "staff sube archivos plantillas" ON storage.objects;
CREATE POLICY "dueño lee archivos plantillas" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'plantillas' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "dueño sube archivos plantillas" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'plantillas' AND (storage.foldername(name))[1] = auth.uid()::text);