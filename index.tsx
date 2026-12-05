import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sistema de matrículas | Inicio" },
      { name: "description", content: "Genere matrículas a partir de las plantillas Excel oficiales de cada carrera." },
      { property: "og:title", content: "Sistema de matrículas | Inicio" },
      { property: "og:description", content: "Genere matrículas a partir de las plantillas Excel oficiales de cada carrera." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="min-h-screen bg-background px-6 py-16 text-foreground sm:px-12">
      <section className="mx-auto max-w-3xl border-t border-border pt-8">
        <h1 className="text-3xl font-semibold sm:text-4xl">Sistema de matrículas</h1>
        <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground">
          Suba la plantilla Excel de cada carrera, elija el cuatrimestre, ingrese los datos del estudiante y descargue la matrícula con el diseño original.
        </p>
        <Link to="/matriculas" className="mt-8 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Entrar al sistema</Link>
      </section>
    </main>
  );
}
