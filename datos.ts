import { supabase } from "@/integrations/supabase/client";
import JSZip from "jszip";
import { analizarPlantilla, llenarPlantilla, valoresDeMatricula, type ClaveCampo } from "./xlsx";
import { matriculasDelCuatrimestre } from "./cuatrimestres";

export interface HojaGuardada {
  nombre: string;
  campos: Partial<Record<ClaveCampo, string>>;
  asignaturas: { abrev: string; codigo: string; nombre: string; precio: string }[];
}
export interface Plantilla {
  id: string; carrera: string; version: number; nombre_archivo: string; storage_path: string;
  hojas: HojaGuardada[]; activa: boolean; created_at: string;
}
export interface Matricula {
  id: string; plantilla_id: string; hoja: string; datos: Partial<Record<ClaveCampo, string>>; created_at: string;
}

export async function listarPlantillas(): Promise<Plantilla[]> {
  const { data, error } = await supabase.from("plantillas").select("*").order("carrera").order("version", { ascending: false });
  if (error) throw error;
  return data as unknown as Plantilla[];
}

export async function listarMatriculas(): Promise<Matricula[]> {
  const { data, error } = await supabase.from("matriculas").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data as unknown as Matricula[];
}

export async function guardarPlantilla(carrera: string, archivo: File, hojas: HojaGuardada[]) {
  const { data: previas, error: e1 } = await supabase.from("plantillas").select("version").eq("carrera", carrera).order("version", { ascending: false }).limit(1);
  if (e1) throw e1;
  const version = (previas?.[0]?.version ?? 0) + 1;
  const ruta = `${crypto.randomUUID()}.xlsx`;
  const { error: e2 } = await supabase.storage.from("plantillas").upload(ruta, archivo, { contentType: archivo.type || undefined });
  if (e2) throw e2;
  const { error: e3 } = await supabase.from("plantillas").update({ activa: false }).eq("carrera", carrera);
  if (e3) throw e3;
  const { error: e4 } = await supabase.from("plantillas").insert({ carrera, version, nombre_archivo: archivo.name, storage_path: ruta, hojas: hojas as never, activa: true });
  if (e4) throw e4;
  return version;
}

async function excelMatricula(p: Plantilla, m: Matricula, original?: ArrayBuffer) {
  const hoja = p.hojas.find((h) => h.nombre === m.hoja);
  if (!hoja) throw new Error("La hoja ya no existe en la plantilla.");
  if (!original) {
    const { data, error } = await supabase.storage.from("plantillas").download(p.storage_path);
    if (error || !data) throw error ?? new Error("No se pudo leer la plantilla.");
    original = await data.arrayBuffer();
  }
  const reconocida = (await analizarPlantilla(original)).find((h) => h.nombre === m.hoja);
  if (!reconocida) throw new Error("No se pudo reconocer la hoja original.");
  const valores = valoresDeMatricula(reconocida, hoja.campos, m.datos);
  return llenarPlantilla(original, m.hoja, valores);
}

function descargarArchivo(bytes: Uint8Array, nombre: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: tipo }));
  const a = document.createElement("a");
  a.href = url; a.download = nombre;
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function descargarMatricula(p: Plantilla, m: Matricula) {
  descargarArchivo(await excelMatricula(p, m), `Matricula - ${m.datos.nombre ?? "estudiante"} - ${p.carrera} - ${m.hoja}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

export async function descargarCuatrimestre(plantillas: Plantilla[], matriculas: Matricula[], carrera: string, hoja: string) {
  const seleccion = matriculasDelCuatrimestre(plantillas, matriculas, carrera, hoja);
  if (!seleccion.length) throw new Error("No hay matrículas en el cuatrimestre seleccionado.");
  const zip = new JSZip();
  const originales = new Map<string, ArrayBuffer>();
  const seguro = (s: string) => s.replace(/[\\/:*?"<>|]/g, "-");
  for (const [i, m] of seleccion.entries()) {
    const p = plantillas.find((pl) => pl.id === m.plantilla_id);
    if (!p) throw new Error("No se encontró la versión original de una matrícula.");
    let original = originales.get(p.id);
    if (!original) {
      const { data, error } = await supabase.storage.from("plantillas").download(p.storage_path);
      if (error || !data) throw error ?? new Error("No se pudo leer la plantilla.");
      original = await data.arrayBuffer();
      originales.set(p.id, original);
    }
    zip.file(`${i + 1} - ${seguro(m.datos.nombre || "estudiante")} - ${seguro(hoja)}.xlsx`, await excelMatricula(p, m, original));
  }
  descargarArchivo(await zip.generateAsync({ type: "uint8array" }), `${seguro(carrera)} - ${seguro(hoja)}.zip`, "application/zip");
}
