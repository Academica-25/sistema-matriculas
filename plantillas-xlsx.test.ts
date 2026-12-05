import { readFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { analizarPlantilla, llenarPlantilla } from "@/modules/plantillas/xlsx";

const archivo = readFileSync(path.resolve(__dirname, "fixtures/agronegocios.xlsx"));

describe("plantillas Excel", () => {
  it("deja visible y activo solo el cuatrimestre elegido para imprimir", async () => {
    const bytes = await llenarPlantilla(archivo, "Primer Cuatrimestre", { C8: "Práctica" });
    const zip = await JSZip.loadAsync(bytes);
    const workbook = zip.file("xl/workbook.xml");
    if (!workbook) throw new Error("Falta el libro");
    const xml = await workbook.async("string");
    const sheets = [...xml.matchAll(/<sheet\b[^>]*\/?>/g)].map((m) => m[0]);
    const visibles = sheets.filter((tag) => !/state="hidden"/.test(tag));
    expect(visibles).toHaveLength(1);
    expect(visibles[0]).toContain('name="Primer Cuatrimestre"');
    expect(xml).toContain('activeTab="3"');
  });
  it("reconoce las hojas tal como vienen en el archivo, sin asumir cantidad", async () => {
    const hojas = await analizarPlantilla(archivo);
    expect(hojas.map((h) => h.nombre)).toEqual(["Cuarto Cuatrimestre", "Tercer Cuatrimestre", "Segundo Cuatrimestre", "Primer Cuatrimestre"]);
  });

  it("toma las asignaturas y precios solo de la plantilla", async () => {
    const primer = (await analizarPlantilla(archivo)).find((h) => h.nombre === "Primer Cuatrimestre")!;
    expect(primer.asignaturas.map((a) => a.abrev)).toEqual(["EAN100", "EAN110", "EAN120", "EAN130"]);
    expect(primer.asignaturas[0]!.precio).toBe("193.5");
    expect(primer.detectados.nombre?.etiquetaCelda).toBe("A8");
  });

  it("escribe solo en la celda indicada y conserva imágenes, fórmulas y demás archivos", async () => {
    const blob = await llenarPlantilla(archivo, "Primer Cuatrimestre", { C8: "Ana Pérez" });
    const antes = await JSZip.loadAsync(archivo);
    const despues = await JSZip.loadAsync(blob);
    expect(Object.keys(despues.files).filter((f) => !f.endsWith("/")).sort()).toEqual(Object.keys(antes.files).filter((f) => !f.endsWith("/")).sort());
    for (const n of Object.keys(antes.files).filter((f) => f.startsWith("xl/media/")))
      expect(await despues.file(n)!.async("base64")).toBe(await antes.file(n)!.async("base64"));
    const releida = (await analizarPlantilla(blob)).find((h) => h.nombre === "Primer Cuatrimestre")!;
    expect(releida.asignaturas).toHaveLength(4);
    const xml = await despues.file("xl/worksheets/sheet4.xml")!.async("string");
    expect(xml).toContain("Ana Pérez");
    expect(xml).toContain("<f>SUM(G13:G16)</f>");
  });
});
