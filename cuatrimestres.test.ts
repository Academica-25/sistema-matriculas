import { describe, expect, it } from "vitest";
import { matriculasDelCuatrimestre } from "@/modules/plantillas/cuatrimestres";
import type { Matricula, Plantilla } from "@/modules/plantillas/datos";

const plantilla = (id: string, carrera: string, version: number): Plantilla => ({ id, carrera, version, nombre_archivo: "original.xlsx", storage_path: "original.xlsx", hojas: ["Primer Cuatrimestre", "Segundo Cuatrimestre"].map((nombre) => ({ nombre, campos: {}, asignaturas: [] })), activa: version === 2, created_at: "2026-12-02" });
const plantillas = [plantilla("v1", "Agronegocios", 1), plantilla("v2", "Agronegocios", 2), plantilla("otra", "Docencia", 1)];
const matricula = (id: string, plantilla_id: string, hoja: string): Matricula => ({ id, plantilla_id, hoja, datos: {}, created_at: "2026-12-02" });
const matriculas = [matricula("primero", "v2", "Primer Cuatrimestre"), matricula("segundo", "v2", "Segundo Cuatrimestre"), matricula("historial", "v1", "Primer Cuatrimestre"), matricula("otra", "otra", "Primer Cuatrimestre")];

describe("salida por cuatrimestre", () => {
  it("incluye solo el cuatrimestre elegido, no todos juntos", () => {
    expect(matriculasDelCuatrimestre(plantillas, matriculas, "Agronegocios", "Primer Cuatrimestre").map((m) => m.id)).toEqual(["primero", "historial"]);
    expect(matriculasDelCuatrimestre(plantillas, matriculas, "Agronegocios", "Segundo Cuatrimestre").map((m) => m.id)).toEqual(["segundo"]);
  });
  it("no permite una salida de todos los cuatrimestres sin elegir uno", () => {
    expect(matriculasDelCuatrimestre(plantillas, matriculas, "Agronegocios", "")).toEqual([]);
  });
});