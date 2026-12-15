import Link from "next/link";
import { contexto } from "@/lib/contexto";
import { salir } from "@/app/entrar/actions";

const SECCIONES = [
  { href: "/pos", nombre: "Vender" },
  { href: "/productos", nombre: "Productos" },
  { href: "/inventario", nombre: "Inventario" },
  { href: "/descuentos", nombre: "Descuentos" },
  { href: "/caja", nombre: "Caja" },
  { href: "/checador", nombre: "Checador" },
] as const;

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const ctx = await contexto();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-4 bg-hog px-4 py-3 text-white">
        <div className="mr-4">
          <p className="text-xs uppercase tracking-wider text-cobre">{ctx.empresa.nombre}</p>
          <p className="text-sm text-white/80">{ctx.sucursal.nombre}</p>
        </div>
        <nav className="flex flex-1 gap-1">
          {SECCIONES.map((s) => (
            <Link key={s.href} href={s.href} className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-white/10">
              {s.nombre}
            </Link>
          ))}
        </nav>
        <form action={salir}>
          <button className="text-sm text-white/80 hover:text-white">Salir</button>
        </form>
      </header>
      <main className="flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
