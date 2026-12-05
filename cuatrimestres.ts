import type { Matricula, Plantilla } from "./datos";

export function matriculasDelCuatrimestre(plantillas: Plantilla[], matriculas: Matricula[], carrera: string, hoja: string) {
  if (!carrera || !hoja) return [];
  const ids = new Set(plantillas.filter((p) => p.carrera === carrera && p.hojas.some((h) => h.nombre === hoja)).map((p) => p.id));
  return matriculas.filter((m) => ids.has(m.plantilla_id) && m.hoja === hoja);
}