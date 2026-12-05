import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export function Shell({ children }: { children: ReactNode }) {
  const cls = "rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground";
  const act = { className: "rounded-md px-3 py-2 text-sm font-medium bg-secondary text-foreground" };
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3">
          <Link to="/" className="mr-4 font-semibold">Sistema de matrículas</Link>
          <Link to="/matriculas" className={cls} activeProps={act}>Matrículas</Link>
          <Link to="/plantillas" className={cls} activeProps={act}>Plantillas</Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
