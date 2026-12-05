import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { analizarPlantilla, llenarPlantilla, valoresDeMatricula } from "@/modules/plantillas/xlsx";

const casos = [
  { archivo: "agronegocios.xlsx", derecha: "G" },
  { archivo: "didactica.xlsx", derecha: "H" },
  { archivo: "entornos.xlsx", derecha: "H" },
  { archivo: "docencia.xlsx", derecha: "I" },
];

describe("espacios de datos de las plantillas oficiales", () => {
  for (const caso of casos) {
    it(`${caso.archivo}: escribe el nombre desde C8 y no en el separador B8, en todos los cuatrimestres`, async () => {
      const bytes = readFileSync(path.resolve(__dirname, "fixtures", caso.archivo));
      const hojas = await analizarPlantilla(bytes);
      for (const hoja of hojas) {
        expect(hoja.campos.nombre).toBe("C8");
        expect(hoja.campos.carrera).toBe("C9");
        expect(hoja.campos.cedula).toBe(`${caso.derecha}8`);
        const nombre = "Cristel Crusli Beitia Muñoz";
        const valores = valoresDeMatricula(hoja, { nombre: "B8", carrera: "B9" }, { nombre, carrera: "Maestría en Docencia Superior" });
        expect(valores["C8"]).toBe(nombre);
        expect(valores["B8"]).toBeUndefined();
        const lleno = await llenarPlantilla(bytes, hoja.nombre, valores);
        const antes = await JSZip.loadAsync(bytes);
        const despues = await JSZip.loadAsync(lleno);
        for (const archivo of Object.keys(antes.files).filter((archivo) => /^xl\/worksheets\/sheet\d+\.xml$/.test(archivo))) {
          const entrada = antes.file(archivo);
          const salida = despues.file(archivo);
          if (!entrada || !salida) throw new Error("Falta una hoja del libro");
          const original = await entrada.async("string");
          const generado = await salida.async("string");
          expect(generado.match(/<mergeCells\b[\s\S]*?<\/mergeCells>/)?.[0]).toBe(original.match(/<mergeCells\b[\s\S]*?<\/mergeCells>/)?.[0]);
          if (generado.includes(nombre)) expect(generado).toMatch(/<c r="C8"[^>]*>[\s\S]*?Cristel Crusli Beitia Muñoz/);
        }
      }
    });
  }

  it("respeta una correspondencia que el administrador configuró en otra celda", async () => {
    const hoja = (await analizarPlantilla(readFileSync(path.resolve(__dirname, "fixtures/agronegocios.xlsx")))).find((h) => h.nombre === "Primer Cuatrimestre");
    if (!hoja) throw new Error("Falta Primer Cuatrimestre");
    expect(valoresDeMatricula(hoja, { nombre: "D20" }, { nombre: "Ana Pérez" })).toEqual({ D20: "Ana Pérez" });
  });
});