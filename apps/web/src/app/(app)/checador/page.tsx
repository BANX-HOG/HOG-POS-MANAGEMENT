import { contexto } from "@/lib/contexto";
import { ultimasChecadas } from "@/lib/jornada";
import { BotonChecar } from "./boton";

const GEOCERCA: Record<string, string> = {
  DENTRO: "en sucursal",
  FUERA: "fuera de la sucursal",
  SIN_GEOCERCA: "sucursal sin geocerca",
  SIN_UBICACION: "sin ubicación",
};

export default async function Checador() {
  const ctx = await contexto();
  const checadas = await ultimasChecadas(ctx);
  const siguiente = checadas[0]?.tipo === "ENTRADA" ? "SALIDA" : "ENTRADA";
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-hog">Checador</h1>
        <p className="text-sm text-tinta/70">{ctx.usuario.nombre} · {ctx.sucursal.nombre}</p>
      </div>
      <BotonChecar siguiente={siguiente} />
      <section className="tarjeta p-0">
        <h2 className="etiqueta p-3">Mis registros</h2>
        <ul>
          {checadas.map((c, i) => (
            <li key={i} className="flex justify-between border-t border-tinta/5 px-3 py-2 text-sm">
              <span>{c.tipo === "ENTRADA" ? "Entrada" : "Salida"} <span className="text-tinta/50">· {GEOCERCA[c.geocerca]}</span></span>
              <span className="tabular-nums">
                {new Date(c.registradoEn).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short", timeZone: ctx.sucursal.zonaHoraria })}
              </span>
            </li>
          ))}
          {checadas.length === 0 && <li className="p-3 text-sm text-tinta/60">Aún no hay registros.</li>}
        </ul>
      </section>
      <p className="text-xs text-tinta/50">
        Registro electrónico de jornada (LFT art. 132 fr. XXXIV). Los registros no se pueden modificar.
      </p>
    </div>
  );
}
