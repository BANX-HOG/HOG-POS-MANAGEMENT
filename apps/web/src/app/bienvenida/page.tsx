import { FormularioEmpresa } from "./formulario";

export default function Bienvenida() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="tarjeta w-full max-w-md space-y-6 p-8">
        <div>
          <p className="etiqueta text-cobre">Paso 1 de 1</p>
          <h1 className="mt-1 text-2xl font-semibold text-hog">Da de alta tu negocio</h1>
          <p className="mt-2 text-sm text-tinta/70">Después podrás agregar más sucursales y personal.</p>
        </div>
        <FormularioEmpresa />
      </div>
    </main>
  );
}
