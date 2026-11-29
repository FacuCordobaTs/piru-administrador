import { useEffect, useRef, useState } from "react";
import { apiLocal } from "../lib/api";
import type { Producto } from "../lib/tipos";

const MAX = 2147483647;
const entero = (n: string) => n.trim() !== "" && Number.isInteger(Number(n)) && Number(n) >= 0 && Number(n) <= MAX;

/**
 * Puntos del producto (suma y canje) y, si tiene variantes, el canje de cada una.
 * Una variante vacía cuesta lo mismo que el producto; con 0 no se canjea
 * (reglas en backend/src/lib/puntos-variantes.ts).
 */
export function FilaPuntosProducto({ producto }: { producto: Producto }) {
  const variantes = producto.variantes ?? [];
  const inicial = [
    String(producto.puntosGanados || 0),
    String(producto.puntosNecesarios || 0),
    ...variantes.map(v => (v.puntosNecesarios == null ? "" : String(v.puntosNecesarios))),
  ];
  const [valores, setValores] = useState(inicial);
  const [estado, setEstado] = useState("");
  const actuales = useRef(inicial), guardados = useRef(inicial.join(","));
  const ocupado = useRef(false), montado = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Suma y canje del producto son obligatorios; el de cada variante puede quedar vacío.
  const valido = (v: string[]) => v.every((n, i) => (i < 2 ? entero(n) : n.trim() === "" || entero(n)));
  async function guardar() {
    if (timer.current) clearTimeout(timer.current);
    if (ocupado.current || !valido(actuales.current) || actuales.current.join(",") === guardados.current) return;
    ocupado.current = true;
    if (montado.current) setEstado("Guardando…");
    try {
      while (valido(actuales.current) && actuales.current.join(",") !== guardados.current) {
        const v = [...actuales.current];
        await apiLocal("/puntos/productos/" + producto.id, {
          method: "PUT",
          body: {
            puntosGanados: Number(v[0]),
            puntosNecesarios: Number(v[1]),
            ...(variantes.length
              ? { variantes: variantes.map((variante, i) => ({ id: variante.id, puntosNecesarios: v[i + 2].trim() === "" ? null : Number(v[i + 2]) })) }
              : {}),
          },
        });
        guardados.current = v.join(",");
      }
      if (montado.current) setEstado(valido(actuales.current) ? "Guardado" : "Ingresá un entero válido");
    } catch {
      if (montado.current) setEstado("No se guardó. Volvé a editar para reintentar.");
    } finally { ocupado.current = false; }
  }
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; if (timer.current) clearTimeout(timer.current); void guardar(); };
  }, []);
  function cambiar(i: number, value: string) {
    const next = [...actuales.current]; next[i] = value;
    actuales.current = next; setValores(next);
    if (timer.current) clearTimeout(timer.current);
    setEstado(valido(next) ? "Pendiente" : "Ingresá un entero válido");
    if (valido(next)) timer.current = setTimeout(() => void guardar(), 600);
  }
  const campo = (i: number, titulo: string, etiqueta: string, placeholder?: string) => (
    <label className="grid gap-1 text-xs text-ink-3">
      {titulo}
      <input aria-label={etiqueta}
        className="min-h-10 w-24 text-sm text-ink" type="number" min={0} max={MAX} step={1} value={valores[i]}
        placeholder={placeholder}
        onChange={e => cambiar(i, e.target.value)} onBlur={() => void guardar()} />
    </label>
  );
  return <li className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-5">
    <p className="min-w-0 flex-1 basis-48 text-sm font-semibold break-words">{producto.nombre}</p>
    <div className="flex items-end gap-4">
      {campo(0, "Suma", "Puntos que suma " + producto.nombre)}
      {campo(1, "Canje", "Puntos para canjear " + producto.nombre)}
      <span className="w-20 pb-3 text-xs text-ink-3" aria-live="polite">{estado}</span>
    </div>
    {variantes.length > 0 && (
      <div className="grid w-full gap-2 border-l-2 border-line pl-4">
        <p className="text-xs text-ink-3">Canje por variante. Vacío: cuesta lo mismo que el producto. Con 0 no se canjea.</p>
        <div className="flex flex-wrap gap-4">
          {variantes.map((variante, i) =>
            <div key={variante.id}>
              {campo(i + 2, variante.nombre, `Puntos para canjear ${producto.nombre} ${variante.nombre}`, valores[1] || "0")}
            </div>
          )}
        </div>
      </div>
    )}
  </li>;
}
