import { useState } from "react";
import { PackageCheck } from "lucide-react";
import { Button, Confirmar, accion } from "../ui";
import { datosLocal } from "../../lib/api";
import { useDatos } from "../../lib/useDatos";

interface PendientesData {
  cantidad: number;
  antiguedadMinimaHoras: number;
}

/**
 * La lista de clientes sólo cuenta pedidos despachados. Si el local no usa el
 * botón "Despachar" del Dashboard, sus clientes no aparecen: este aviso dice
 * cuántos pedidos viejos quedaron abiertos y los despacha todos de una.
 */
export function PedidosSinDespachar({
  restauranteId,
  onDespachados,
}: {
  restauranteId: number;
  onDespachados: () => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const d = useDatos(
    () =>
      datosLocal<PendientesData>("/clientes/pedidos-sin-despachar").catch(
        () => null,
      ),
    [restauranteId],
  );
  const cantidad = d.data?.cantidad ?? 0;
  if (!cantidad) return null;
  const horas = d.data?.antiguedadMinimaHoras ?? 12;
  const despachar = () =>
    accion(async () => {
      const r = await datosLocal<{ despachados: number }>(
        "/clientes/pedidos-sin-despachar/despachar",
        { method: "POST" },
      );
      d.recargar();
      onDespachados();
      return r;
    }, "Pedidos despachados");
  return (
    <section
      aria-label="Pedidos sin despachar"
      className="mb-6 flex flex-col gap-4 rounded-[20px] border border-line bg-surface p-5 sm:flex-row sm:items-center"
    >
      <PackageCheck size={22} aria-hidden="true" className="shrink-0 text-ink-3" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          <span className="tabular-nums">{cantidad}</span>{" "}
          {cantidad === 1 ? "pedido sin despachar" : "pedidos sin despachar"}
        </p>
        <p className="muted mt-1">
          Sólo cuentan los pedidos despachados: sus clientes todavía no
          aparecen en esta lista.
        </p>
      </div>
      <Button
        variant="secondary"
        className="shrink-0"
        onClick={() => setConfirmar(true)}
      >
        Despachar todos
      </Button>
      <Confirmar
        open={confirmar}
        onOpenChange={setConfirmar}
        title={`¿Despachar ${cantidad} ${cantidad === 1 ? "pedido" : "pedidos"}?`}
        text={`Se marcan como despachados los pedidos abiertos de hace más de ${horas} horas, como si tocaras "Despachar" en cada uno: suman puntos si tenés el club y no se avisa a los clientes. Los más recientes quedan en el Dashboard.`}
        confirmLabel="Despachar todos"
        onConfirm={despachar}
      />
    </section>
  );
}
