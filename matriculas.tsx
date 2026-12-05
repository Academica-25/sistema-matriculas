import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Shell } from "@/components/AppNav";
import { CAMPOS, type ClaveCampo } from "@/modules/plantillas/xlsx";
import { descargarCuatrimestre, descargarMatricula, listarMatriculas, listarPlantillas } from "@/modules/plantillas/datos";
import { matriculasDelCuatrimestre } from "@/modules/plantillas/cuatrimestres";

export const Route = createFileRoute("/matriculas")({
  head: () => ({
    meta: [
      { title: "Matrículas | Sistema de matrículas" },
      { name: "description", content: "Registre matrículas y descargue únicamente el cuatrimestre elegido con el formato oficial de la carrera." },
      { property: "og:title", content: "Matrículas | Sistema de matrículas" },
      { property: "og:description", content: "Registre matrículas y descargue únicamente el cuatrimestre elegido con el formato oficial de la carrera." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Shell><MatriculasPage /></Shell>,
});

const sel = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

function MatriculasPage() {
  const qc = useQueryClient();
  const { data: plantillas = [] } = useQuery({ queryKey: ["plantillas"], queryFn: listarPlantillas });
  const { data: matriculas = [] } = useQuery({ queryKey: ["matriculas"], queryFn: listarMatriculas });
  const activas = useMemo(() => plantillas.filter((plantilla) => plantilla.activa), [plantillas]);
  const [pid, setPid] = useState("");
  const [hojaN, setHojaN] = useState("");
  const [datos, setDatos] = useState<Partial<Record<ClaveCampo, string>>>({});
  const [descargando, setDescargando] = useState(false);

  useEffect(() => {
    if (!pid && activas.length === 1) setPid(activas[0]!.id);
  }, [activas, pid]);

  const p = activas.find((plantilla) => plantilla.id === pid);
  const hoja = p?.hojas.find((item) => item.nombre === hojaN);
  const seleccion = matriculasDelCuatrimestre(plantillas, matriculas, p?.carrera ?? "", hojaN);
  const campos = useMemo(() => CAMPOS.filter((campo) => hoja?.campos[campo.clave] && campo.clave !== "carrera" && campo.clave !== "cuatrimestre"), [hoja]);
  const porId = new Map(plantillas.map((plantilla) => [plantilla.id, plantilla]));

  function cambiarCarrera(valor: string) {
    setPid(valor);
    setHojaN("");
    setDatos({});
  }

  function cambiarCuatrimestre(valor: string) {
    setHojaN(valor);
    setDatos({});
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!p || !hoja) return;
    const limpios = Object.fromEntries(Object.entries({ ...datos, carrera: p.carrera, cuatrimestre: hoja.nombre }).filter(([k, v]) => v?.trim() && hoja.campos[k as ClaveCampo]));
    const { error } = await supabase.from("matriculas").insert({ plantilla_id: p.id, hoja: hoja.nombre, datos: limpios });
    if (error) { toast.error("No se pudo guardar: " + error.message); return; }
    toast.success(`Matrícula guardada en ${hoja.nombre}`);
    setDatos({});
    qc.invalidateQueries({ queryKey: ["matriculas"] });
  }

  async function borrar(id: string) {
    if (!confirm("¿Eliminar esta matrícula?")) return;
    const { error } = await supabase.from("matriculas").delete().eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["matriculas"] });
  }

  if (activas.length === 0) return (
    <div><h1 className="text-2xl font-semibold">Matrículas</h1>
      <p className="mt-3 text-muted-foreground">Primero suba la plantilla Excel de una carrera.</p>
      <Link to="/plantillas" className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Ir a plantillas</Link></div>
  );

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-border bg-card p-4">
        <h1 className="text-2xl font-semibold">Matrículas por cuatrimestre</h1>
        <p className="mt-1 text-sm text-muted-foreground">Elija una carrera y un solo cuatrimestre. No necesita completar ni imprimir los demás.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="pl">1. Carrera</Label>
            <select id="pl" className={sel} value={pid} onChange={(e) => cambiarCarrera(e.target.value)}>
              <option value="">Seleccione…</option>
              {activas.map((plantilla) => <option key={plantilla.id} value={plantilla.id}>{plantilla.carrera} (v{plantilla.version})</option>)}
            </select>
          </div>
          <div>
            <Label htmlFor="hj">2. Cuatrimestre que va a trabajar</Label>
            <select id="hj" className={sel} value={hojaN} onChange={(e) => cambiarCuatrimestre(e.target.value)} disabled={!p}>
              <option value="">Seleccione un cuatrimestre…</option>
              {p?.hojas.map((item) => <option key={item.nombre} value={item.nombre}>{item.nombre}</option>)}
            </select>
            {!p && <p className="mt-1 text-xs text-muted-foreground">Primero seleccione la carrera.</p>}
          </div>
        </div>
        {p && hoja && <p className="mt-4 rounded-md bg-muted px-3 py-2 text-sm font-medium">Trabajando únicamente con: {p.carrera} — {hoja.nombre}</p>}
      </section>

      {p && hoja && (
        <>
          <section>
            <h2 className="text-lg font-semibold">Nueva matrícula de {hoja.nombre}</h2>
            <form onSubmit={guardar} className="mt-4 space-y-4 rounded-lg border border-border bg-card p-4">
              {hoja.asignaturas.length > 0 && (
                <div className="text-sm">
                  <p className="font-medium">Asignaturas de este cuatrimestre</p>
                  <ul className="mt-1 text-muted-foreground">{hoja.asignaturas.map((a) => <li key={a.abrev + a.codigo}>{a.abrev} · {a.codigo} · {a.nombre} · B/. {a.precio}</li>)}</ul>
                </div>
              )}
              {campos.length === 0 ? <p className="text-sm text-destructive">Esta hoja no tiene celdas configuradas. Configúrelas en Plantillas.</p> : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {campos.map((campo) => (
                    <div key={campo.clave} className={campo.clave === "observacion" ? "sm:col-span-2" : ""}>
                      <Label htmlFor={campo.clave}>{campo.etiqueta}</Label>
                      <Input id={campo.clave} type={campo.clave === "fecha" ? "date" : campo.clave === "correo" ? "email" : "text"} value={datos[campo.clave] ?? ""} onChange={(e) => setDatos({ ...datos, [campo.clave]: e.target.value })} />
                    </div>
                  ))}
                </div>
              )}
              <Button type="submit" disabled={campos.length === 0}>Guardar en {hoja.nombre}</Button>
            </form>
          </section>

          <section className="rounded-lg border border-border bg-card p-4">
            <h2 className="text-lg font-semibold">Imprimir solamente {hoja.nombre}</h2>
            <p className="mt-1 text-sm text-muted-foreground">La descarga incluye únicamente las matrículas guardadas en este cuatrimestre.</p>
            <Button className="mt-4" disabled={!seleccion.length || descargando} onClick={async () => {
              setDescargando(true);
              try { await descargarCuatrimestre(plantillas, matriculas, p.carrera, hoja.nombre); }
              catch (e) { toast.error((e as Error).message); }
              finally { setDescargando(false); }
            }}>{descargando ? "Preparando…" : `Descargar Excel de ${hoja.nombre} para imprimir`}</Button>
            {seleccion.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Todavía no hay matrículas guardadas en {hoja.nombre}. Puede agregar la primera arriba; los otros cuatrimestres no son necesarios.</p> : (
              <div className="mt-3 overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-left text-muted-foreground"><th>Estudiante</th><th>Cédula</th><th>Carrera</th><th>Cuatrimestre</th><th></th></tr></thead>
                <tbody>{seleccion.map((m) => { const pl = porId.get(m.plantilla_id); return (
                  <tr key={m.id} className="border-t border-border">
                    <td className="py-1.5">{m.datos.nombre ?? "—"}</td><td>{m.datos.cedula ?? "—"}</td>
                    <td>{pl ? `${pl.carrera} (v${pl.version})` : "—"}</td><td>{m.hoja}</td>
                    <td className="space-x-2 text-right">
                      <Button size="sm" variant="outline" disabled={!pl} onClick={() => pl && descargarMatricula(pl, m).catch((e) => toast.error((e as Error).message))}>Descargar Excel</Button>
                      <Button size="sm" variant="ghost" onClick={() => borrar(m.id)}>Eliminar</Button>
                    </td>
                  </tr>); })}</tbody>
              </table></div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
