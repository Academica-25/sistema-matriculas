CREATE TABLE public.plantillas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  carrera text NOT NULL,
  version int NOT NULL,
  nombre_archivo text NOT NULL,
  storage_path text NOT NULL,
  hojas jsonb NOT NULL,
  activa boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (carrera, version)
);
GRANT SELECT, INSERT, UPDATE ON public.plantillas TO authenticated;
GRANT ALL ON public.plantillas TO service_role;
ALTER TABLE public.plantillas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff lee plantillas" ON public.plantillas FOR SELECT TO authenticated USING (true);
CREATE POLICY "staff crea plantillas" ON public.plantillas FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "staff actualiza plantillas" ON public.plantillas FOR UPDATE TO authenticated USING (true);

CREATE TABLE public.matriculas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plantilla_id uuid NOT NULL REFERENCES public.plantillas(id),
  hoja text NOT NULL,
  datos jsonb NOT NULL,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.matriculas TO authenticated;
GRANT ALL ON public.matriculas TO service_role;
ALTER TABLE public.matriculas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff lee matriculas" ON public.matriculas FOR SELECT TO authenticated USING (true);
CREATE POLICY "staff crea matriculas" ON public.matriculas FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "staff edita matriculas" ON public.matriculas FOR UPDATE TO authenticated USING (true);
CREATE POLICY "staff borra matriculas" ON public.matriculas FOR DELETE TO authenticated USING (true);

CREATE POLICY "staff lee archivos plantillas" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'plantillas');
CREATE POLICY "staff sube archivos plantillas" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'plantillas');