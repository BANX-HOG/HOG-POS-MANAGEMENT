import { Formularios } from "./formularios";

export default function Entrar() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="tarjeta w-full max-w-sm space-y-6 p-8">
        <div>
          <p className="etiqueta text-cobre">HOG POS</p>
          <h1 className="mt-1 text-2xl font-semibold text-hog">Bienvenido</h1>
        </div>
        <Formularios />
      </div>
    </main>
  );
}
