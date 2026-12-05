import JSZip from "jszip";

/** Campos que el formulario puede llenar, solo si la plantilla los contiene. */
export const CAMPOS = [
  { clave: "codigo", etiqueta: "Código de Matrícula", patron: /^c[oó]digo de matr/ },
  { clave: "grupo", etiqueta: "Grupo", patron: /^grupo/ },
  { clave: "sede", etiqueta: "Sede", patron: /^sede/ },
  { clave: "fecha", etiqueta: "Fecha", patron: /^fecha$/ },
  { clave: "cuatrimestre", etiqueta: "Cuatrimestre", patron: /^cuatrimestre/ },
  { clave: "anio", etiqueta: "Año", patron: /^a[ñn]o$/ },
  { clave: "nombre", etiqueta: "Nombre", patron: /^nombre/ },
  { clave: "cedula", etiqueta: "Cédula", patron: /^c[eé]dula/ },
  { clave: "carrera", etiqueta: "Carrera", patron: /^carrera/ },
  { clave: "telefono", etiqueta: "Teléfono / Celular", patron: /^(tel[eé]fono|celular)/ },
  { clave: "correo", etiqueta: "Correo", patron: /^correo/ },
  { clave: "observacion", etiqueta: "Observación", patron: /^observaci/ },
] as const;
export type ClaveCampo = (typeof CAMPOS)[number]["clave"];

export interface CampoDetectado { etiquetaCelda: string; etiqueta: string; celda: string }
export interface HojaPlantilla {
  nombre: string;
  /** clave -> celda donde se escribe el dato */
  campos: Partial<Record<ClaveCampo, string>>;
  detectados: Partial<Record<ClaveCampo, CampoDetectado>>;
  noReconocidos: ClaveCampo[];
  asignaturas: { abrev: string; codigo: string; nombre: string; precio: string }[];
}

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const encode = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function colANum(col: string) { let n = 0; for (const ch of col) n = n * 26 + ch.charCodeAt(0) - 64; return n; }
export function numACol(n: number) { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
export function partirRef(ref: string) {
  const m = /^([A-Z]+)(\d+)$/.exec(ref.toUpperCase());
  if (!m) return null;
  return { col: colANum(m[1]!), fila: Number(m[2]) };
}
export const refValida = (ref: string) => partirRef(ref) !== null;

async function hojasDelLibro(zip: JSZip) {
  const wb = await zip.file("xl/workbook.xml")!.async("string");
  const rels = await zip.file("xl/_rels/workbook.xml.rels")!.async("string");
  const relMap = new Map<string, string>();
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /Id="([^"]+)"/.exec(m[0])?.[1]; const t = /Target="([^"]+)"/.exec(m[0])?.[1];
    if (id && t) relMap.set(id, t.startsWith("/") ? t.slice(1) : "xl/" + t);
  }
  const out: { nombre: string; ruta: string }[] = [];
  for (const m of wb.matchAll(/<sheet\b[^>]*\/?>/g)) {
    const nombre = decode(/name="([^"]*)"/.exec(m[0])?.[1] ?? "");
    const rid = /r:id="([^"]+)"/.exec(m[0])?.[1];
    const ruta = rid ? relMap.get(rid) : undefined;
    if (ruta) out.push({ nombre, ruta });
  }
  return out;
}

async function textosCompartidos(zip: JSZip) {
  const f = zip.file("xl/sharedStrings.xml");
  if (!f) return [];
  const xml = await f.async("string");
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    decode([...m[1]!.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")),
  );
}

function leerCeldas(xml: string, sst: string[]) {
  const celdas = new Map<string, string>();
  for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const attrs = m[1]!; const body = m[2] ?? "";
    const r = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1]; if (!r) continue;
    const t = /\bt="([^"]+)"/.exec(attrs)?.[1];
    let v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
    if (t === "s" && v !== undefined) v = sst[Number(v)];
    else if (t === "inlineStr") v = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join("");
    else if (v === undefined && /<f>/.test(body)) v = "=" + decode(/<f>([\s\S]*?)<\/f>/.exec(body)![1]!);
    if (v !== undefined && v !== "") celdas.set(r, decode(v));
  }
  const merges = [...xml.matchAll(/<mergeCell ref="([A-Z]+\d+):([A-Z]+\d+)"/g)].map((m) => [m[1]!, m[2]!] as const);
  return { celdas, merges };
}

const normal = (s: string) => s.toLowerCase().replace(/[:\s]+$/g, "").replace(/\s+/g, " ").trim();

/** Infer spacer columns from the template's own merged input ranges and widths. */
function celdaEntrada(xml: string, ref: string, merges: readonly (readonly [string, string])[], celdas: Map<string, string>) {
  const p = partirRef(ref);
  if (!p) return ref;
  const etiquetaCombinada = merges.find(([inicio]) => inicio === ref);
  const fin = etiquetaCombinada ? partirRef(etiquetaCombinada[1]) : p;
  if (!fin) return ref;
  let col = fin.col + 1;
  const siguiente = numACol(col) + p.fila;
  const haySeparador = !etiquetaCombinada && merges.some(([inicio]) => {
    const posicion = partirRef(inicio);
    return posicion?.col === p.col + 2 && posicion.fila <= 10 && posicion.fila >= 5;
  });
  const ancho = [...xml.matchAll(/<col\b[^>]*\/>/g)].find((m) => {
    const min = Number(/\bmin="(\d+)"/.exec(m[0])?.[1]);
    const max = Number(/\bmax="(\d+)"/.exec(m[0])?.[1]);
    return min <= col && max >= col;
  });
  const estrecha = ancho ? Number(/\bwidth="([\d.]+)"/.exec(ancho[0])?.[1]) < 3 : false;
  if (!celdas.has(siguiente) && (haySeparador || estrecha)) col++;
  return numACol(col) + p.fila;
}

export function analizarHoja(nombre: string, xml: string, sst: string[]): HojaPlantilla {
  const { celdas, merges } = leerCeldas(xml, sst);
  const campos: HojaPlantilla["campos"] = {}; const detectados: HojaPlantilla["detectados"] = {};
  for (const [ref, val] of celdas) {
    const n = normal(val);
    for (const c of CAMPOS) {
      if (detectados[c.clave] || !c.patron.test(n)) continue;
      const celda = celdaEntrada(xml, ref, merges, celdas);
      detectados[c.clave] = { etiquetaCelda: ref, etiqueta: val.trim(), celda };
      campos[c.clave] = celda;
    }
  }
  const noReconocidos = CAMPOS.map((c) => c.clave).filter((k) => !detectados[k]);
  // Asignaturas: filas debajo del encabezado "Asignatura" con código en la columna "Código Asig."
  const asignaturas: HojaPlantilla["asignaturas"] = [];
  const enc = [...celdas].find(([, v]) => normal(v) === "asignatura");
  if (enc) {
    const fila = partirRef(enc[0])!.fila;
    const colDe = (re: RegExp) => { const e = [...celdas].find(([r, v]) => partirRef(r)!.fila === fila && re.test(normal(v))); return e ? partirRef(e[0])!.col : null; };
    const cA = colDe(/^abrev/), cC = colDe(/^c[oó]digo/), cN = partirRef(enc[0])!.col, cP = colDe(/^precio/);
    for (let f = fila + 1; f < fila + 40; f++) {
      const g = (c: number | null) => (c ? celdas.get(numACol(c) + f) ?? "" : "");
      if (!g(cC) && !g(cN)) break;
      asignaturas.push({ abrev: g(cA), codigo: g(cC), nombre: g(cN), precio: g(cP) });
    }
  }
  return { nombre, campos, detectados, noReconocidos, asignaturas };
}

export async function analizarPlantilla(data: ArrayBuffer | Uint8Array): Promise<HojaPlantilla[]> {
  const zip = await JSZip.loadAsync(data);
  const sst = await textosCompartidos(zip);
  const hojas = await hojasDelLibro(zip);
  const out: HojaPlantilla[] = [];
  for (const h of hojas) out.push(analizarHoja(h.nombre, await zip.file(h.ruta)!.async("string"), sst));
  return out;
}

/** Repair only the old adjacent-cell suggestion; keep administrator overrides. */
export function valoresDeMatricula(hoja: HojaPlantilla, campos: Partial<Record<ClaveCampo, string>>, datos: Partial<Record<ClaveCampo, string>>) {
  const valores: Record<string, string> = {};
  for (const [clave, configurada] of Object.entries(campos)) {
    const campo = clave as ClaveCampo;
    const valor = datos[campo];
    if (!configurada || !valor) continue;
    const detectado = hoja.detectados[campo];
    const etiqueta = detectado ? partirRef(detectado.etiquetaCelda) : null;
    const antigua = etiqueta ? numACol(etiqueta.col + 1) + etiqueta.fila : "";
    const celda = detectado && configurada === antigua ? detectado.celda : configurada;
    valores[celda] = valor;
  }
  return valores;
}

function escribirCelda(xml: string, ref: string, valor: string, estilo?: number) {
  const p = partirRef(ref)!;
  const nueva = (s: string) => `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${encode(valor)}</t></is></c>`;
  const re = new RegExp(`<c\\b[^>]*\\br="${ref}"[^>]*?(?:\\/>|>[\\s\\S]*?<\\/c>)`);
  const existente = re.exec(xml);
  if (existente) {
    const s = /\bs="(\d+)"/.exec(existente[0])?.[1];
    return xml.replace(re, nueva(estilo !== undefined ? ` s="${estilo}"` : s ? ` s="${s}"` : ""));
  }
  const reFila = new RegExp(`<row\\b[^>]*\\br="${p.fila}"[^>]*?(?:\\/>|>([\\s\\S]*?)<\\/row>)`);
  const fila = reFila.exec(xml);
  if (fila) {
    const abre = /^<row\b[^>]*?(?=\/?>)/.exec(fila[0])![0];
    const cuerpo = fila[1] ?? "";
    const celdas = [...cuerpo.matchAll(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)].map((m) => m[0]);
    const idx = celdas.findIndex((c) => partirRef(/\br="([A-Z]+\d+)"/.exec(c)![1]!)!.col > p.col);
    const atributo = estilo !== undefined ? ` s="${estilo}"` : "";
    if (idx === -1) celdas.push(nueva(atributo)); else celdas.splice(idx, 0, nueva(atributo));
    return xml.replace(fila[0], `${abre}>${celdas.join("")}</row>`);
  }
  const filas = [...xml.matchAll(/<row\b[^>]*\br="(\d+)"/g)];
  const sig = filas.find((m) => Number(m[1]) > p.fila);
  const nuevaFila = `<row r="${p.fila}">${nueva(estilo !== undefined ? ` s="${estilo}"` : "")}</row>`;
  if (sig) return xml.slice(0, sig.index) + nuevaFila + xml.slice(sig.index);
  if (/<sheetData\s*\/>/.test(xml)) return xml.replace(/<sheetData\s*\/>/, `<sheetData>${nuevaFila}</sheetData>`);
  return xml.replace("</sheetData>", `${nuevaFila}</sheetData>`);
}

/**
 * Devuelve una copia del Excel original con los valores escritos solo en las celdas indicadas.
 * Conserva logos, bordes, combinaciones, tamaños y fórmulas. Solo los datos escritos
 * reciben una copia de su estilo con ajuste de texto al ancho disponible.
 */
export async function llenarPlantilla(data: ArrayBuffer | Uint8Array, hoja: string, valores: Record<string, string>) {
  const zip = await JSZip.loadAsync(data);
  const hojas = await hojasDelLibro(zip);
  const idx = hojas.findIndex((h) => h.nombre === hoja);
  if (idx < 0) throw new Error(`La hoja "${hoja}" no existe en la plantilla.`);
  let xml = await zip.file(hojas[idx]!.ruta)!.async("string");
  const estilosArchivo = zip.file("xl/styles.xml");
  let estilos = estilosArchivo ? await estilosArchivo.async("string") : "";
  const bloque = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(estilos);
  const formatos = bloque?.[1] ? [...bloque[1].matchAll(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g)].map((m) => m[0]) : [];
  const ajustados = new Map<number, number>();
  for (const [ref, v] of Object.entries(valores)) {
    if (!v.trim() || !refValida(ref)) continue;
    const destino = ref.toUpperCase();
    const celda = new RegExp(`<c\\b[^>]*\\br="${destino}"[^>]*>`).exec(xml)?.[0];
    const base = Number(/\bs="(\d+)"/.exec(celda ?? "")?.[1] ?? 0);
    let estilo = ajustados.get(base);
    const formato = formatos[base];
    if (estilo === undefined && formato) {
      let copia = formato.replace(/\sapplyAlignment="[^"]*"/g, "");
      copia = copia.replace(/^<xf\b/, '<xf applyAlignment="1"');
      const alinear = (tag: string) => tag.replace(/\s(shrinkToFit|wrapText)="[^"]*"/g, "").replace(/\/>$/, ' wrapText="0" shrinkToFit="1"/>');
      if (/<alignment\b/.test(copia)) copia = copia.replace(/<alignment\b[^>]*\/>/, alinear);
      else copia = copia.endsWith("/>") ? copia.slice(0, -2) + '><alignment wrapText="0" shrinkToFit="1"/></xf>' : copia.replace("</xf>", '<alignment wrapText="0" shrinkToFit="1"/></xf>');
      estilo = formatos.length;
      formatos.push(copia);
      ajustados.set(base, estilo);
    }
    xml = escribirCelda(xml, destino, v, estilo);
  }
  if (bloque && ajustados.size) {
    estilos = estilos.replace(bloque[0], `<cellXfs count="${formatos.length}">${formatos.join("")}</cellXfs>`);
    zip.file("xl/styles.xml", estilos);
  }
  zip.file(hojas[idx]!.ruta, xml);
  let wb = await zip.file("xl/workbook.xml")!.async("string");
  let i = 0;
  wb = wb.replace(/<sheet\b[^>]*?\/>/g, (tag) => {
    const t = tag.replace(/\sstate="[^"]*"/, "");
    return i++ === idx ? t : t.replace(/\/>$/, ' state="hidden"/>');
  });
  wb = wb.replace(/(<workbookView\b[^>]*?)\s(activeTab|firstSheet)="\d+"/g, "$1").replace(/(<workbookView\b[^>]*?)(\/?>)/, `$1 activeTab="${idx}" firstSheet="${idx}"$2`);
  wb = /<calcPr\b/.test(wb) ? wb.replace(/<calcPr\b([^>]*?)\/>/, (_m, a: string) => `<calcPr${a.replace(/\sfullCalcOnLoad="[^"]*"/, "")} fullCalcOnLoad="1"/>`) : wb.replace("</workbook>", '<calcPr fullCalcOnLoad="1"/></workbook>');
  zip.file("xl/workbook.xml", wb);
  for (let j = 0; j < hojas.length; j++) if (j !== idx) {
    const f = zip.file(hojas[j]!.ruta)!; zip.file(hojas[j]!.ruta, (await f.async("string")).replace(/\stabSelected="1"/g, ""));
  }
  return zip.generateAsync({ type: "uint8array", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
