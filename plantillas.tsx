import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Shell } from "@/components/AppNav";
import { analizarPlantilla, CAMPOS, refValida, type HojaPlantilla, type ClaveCampo } from "@/modules/plantillas/xlsx";
import { guardarPlantilla, listarPlantillas } from "@/modules/plantillas/datos";

export const Route = createFileRoute("/plantillas")({
  head: () => ({
    meta: [
      { title: "Plantillas | Sistema de matrículas" },
      { name: "description", content: "Suba y versione las plantillas Excel oficiales de cada carrera." },
      { property: "og:title", content: "Plantillas | Sistema de matrículas" },
      { property: "og:description", content: "Suba y versione las plantillas Excel oficiales de cada carrera." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Shell><PlantillasPage /></Shell>,
});

function PlantillasPage() {
  const qc = useQueryClient();
  const { data: plantillas = [] } = useQuery({ queryKey: ["plantillas"], queryFn: listarPlantillas });
  const [carrera, setCarrera] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [hojas, setHojas] = useState<HojaPlantilla[] | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function elegir(f: File | null) {
    setArchivo(f); setHojas(null);
    if (!f) return;
    try {
      setHojas(await analizarPlantilla(await f.arrayBuffer()));
      if (!carrera) setCarrera(f.name.replace(/\.xlsx$/i, "").replace(/^Plantilla[_ ]*(de[_ ]|en[_ ])?/i, "").replace(/_/g, " "));
    } catch { toast.error("No se pudo leer el archivo. Debe ser un Excel .xlsx"); }
  }
  function cambiarCelda(i: number, clave: ClaveCampo, valor: string) {
    setHojas((hs) => hs!.map((h, j) => (j === i ? { ...h, campos: { ...h.campos, [clave]: valor.toUpperCase() } } : h)));
  }
  const invalidas = (hojas ?? []).some((h) => Object.values(h.campos).some((c) => c && !refValida(c)));

  async function guardar() {
    if (!archivo || !hojas || !carrera.trim()) return;
    setGuardando(true);
    try {
      const v = await guardarPlantilla(carrera.trim(), archivo, hojas.map((h) => ({
        nombre: h.nombre,
        campos: Object.fromEntries(Object.entries(h.campos).filter(([, c]) => c && refValida(c))),
        asignaturas: h.asignaturas,
      })));
      toast.success(`Plantilla guardada como versión ${v}`);
      setArchivo(null); setHojas(null); setCarrera("");
      qc.invalidateQueries({ queryKey: ["plantillas"] });
    } catch (e) { toast.error("No se pudo guardar: " + (e as Error).message); } finally { setGuardando(false); }
  }

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-semibold">Plantillas por carrera</h1>
        <p className="mt-1 text-sm text-muted-foreground">Cada archivo subido es la fuente oficial. Subir uno nuevo para la misma carrera crea otra versión; las matrículas anteriores siguen usando la suya.</p>
        <div className="mt-6 grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2">
          <div><Label htmlFor="f">Archivo Excel (.xlsx)</Label><Input id="f" type="file" accept=".xlsx" onChange={(e) => elegir(e.target.files?.[0] ?? null)} /></div>
          <div><Label htmlFor="c">Carrera</Label><Input id="c" value={carrera} onChange={(e) => setCarrera(e.target.value)} list="carreras" placeholder="Nombre de la carrera" />
            <datalist id="carreras">{[...new Set(plantillas.map((p) => p.carrera))].map((c) => <option key={c} value={c} />)}</datalist></div>
        </div>
      </section>

      {hojas && (
        <section className="space-y-6">
          <h2 className="text-lg font-semibold">Revise la correspondencia de celdas ({hojas.length} hojas encontradas)</h2>
          <p className="text-sm text-muted-foreground">El sistema propone en qué celda va cada dato, junto a la etiqueta que encontró. Corríjala si no es la correcta. Los datos que la plantilla no tiene quedan vacíos y no aparecerán en el formulario.</p>
          {hojas.map((h, i) => (
            <div key={h.nombre} className="rounded-lg border border-border bg-card p-4">
              <h3 className="font-semibold">{h.nombre}</h3>
              <table className="mt-3 w-full text-sm">
                <thead><tr className="text-left text-muted-foreground"><th className="py-1">Dato</th><th>Etiqueta en la plantilla</th><th>Celda donde se escribe</th></tr></thead>
                <tbody>
                  {CAMPOS.map((c) => {
                    const d = h.detectados[c.clave]; const v = h.campos[c.clave] ?? "";
                    return (
                      <tr key={c.clave} className="border-t border-border">
                        <td className="py-1.5">{c.etiqueta}</td>
                        <td className={d ? "" : "text-destructive"}>{d ? `${d.etiqueta} (${d.etiquetaCelda})` : "No encontrado: escriba la celda si existe"}</td>
                        <td><Input className={`h-8 w-24 ${v && !refValida(v) ? "border-destructive" : ""}`} value={v} onChange={(e) => cambiarCelda(i, c.clave, e.target.value)} placeholder="—" aria-label={`Celda de ${c.etiqueta} en ${h.nombre}`} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {h.asignaturas.length > 0 && (
                <p className="mt-3 text-xs text-muted-foreground">Asignaturas leídas: {h.asignaturas.map((a) => `${a.abrev} ${a.nombre}`).join(" · ")}</p>
              )}
            </div>
          ))}
          <Button onClick={guardar} disabled={guardando || invalidas || !carrera.trim()}>{guardando ? "Guardando…" : "Confirmar y guardar plantilla"}</Button>
          {invalidas && <p className="text-sm text-destructive">Hay celdas con formato inválido (ej. correcto: C8).</p>}
        </section>
      )}

      <section>
        <h2 className="text-lg font-semibold">Plantillas guardadas</h2>
        {plantillas.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Aún no hay plantillas.</p> : (
          <table className="mt-3 w-full text-sm">
            <thead><tr className="text-left text-muted-foreground"><th>Carrera</th><th>Versión</th><th>Hojas</th><th>Archivo</th><th>Estado</th></tr></thead>
            <tbody>{plantillas.map((p) => (
              <tr key={p.id} className="border-t border-border"><td className="py-1.5">{p.carrera}</td><td>{p.version}</td><td>{p.hojas.map((h) => h.nombre).join(", ")}</td><td>{p.nombre_archivo}</td><td>{p.activa ? "En uso" : "Histórica"}</td></tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </div>
  );
}
