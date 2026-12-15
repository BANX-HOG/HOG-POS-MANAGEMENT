-- Cobro dividido, propina por forma de pago, descuentos y cortesías, gastos de caja
-- y ventas hechas sin conexión. Ideas tomadas del POS de Doña Concha.

-- ── Descuentos configurables por empresa ──────────────────────────────────
CREATE TABLE descuentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  -- PORCENTAJE: valor en puntos base (1000 = 10%). MONTO: centavos. CORTESIA: no se cobra.
  tipo text NOT NULL CHECK (tipo IN ('PORCENTAJE', 'MONTO', 'CORTESIA')),
  valor bigint NOT NULL DEFAULT 0 CHECK (valor >= 0),
  activo boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, nombre),
  CHECK (tipo <> 'PORCENTAJE' OR valor <= 10000)
);

-- ── Ventas: descuento aplicado, cortesía, quién cobró y si se hizo sin red ──
ALTER TABLE ventas
  ADD COLUMN descuento_id uuid REFERENCES descuentos(id),
  ADD COLUMN descuento_nombre text,
  ADD COLUMN cortesia boolean NOT NULL DEFAULT false,
  -- Cortesía: lo regalado a precio de lista. Es costo, no venta.
  ADD COLUMN costo_cortesia_centavos bigint NOT NULL DEFAULT 0 CHECK (costo_cortesia_centavos >= 0),
  ADD COLUMN vendedor_nombre text,
  ADD COLUMN sin_conexion boolean NOT NULL DEFAULT false;

-- ── Cobros: la propina va aparte en el pago con el que se dejó ─────────────
ALTER TABLE cobros DROP CONSTRAINT IF EXISTS cobros_monto_centavos_check;
ALTER TABLE cobros
  ADD COLUMN propina_centavos bigint NOT NULL DEFAULT 0 CHECK (propina_centavos >= 0),
  ADD COLUMN recibido_centavos bigint CHECK (recibido_centavos >= 0),
  ADD COLUMN cambio_centavos bigint CHECK (cambio_centavos >= 0),
  ADD COLUMN referencia text,
  -- Un pago en efectivo de $0 con propina es válido (pagó con tarjeta y dejó la propina en efectivo).
  ADD CONSTRAINT cobros_monto_valido CHECK (monto_centavos >= 0 AND monto_centavos + propina_centavos > 0);

-- ── Movimientos manuales de caja (solo se agregan) ─────────────────────────
CREATE TABLE movimientos_caja (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  sucursal_id uuid NOT NULL REFERENCES sucursales(id),
  turno_id uuid NOT NULL REFERENCES turnos_caja(id),
  tipo text NOT NULL CHECK (tipo IN ('GASTO', 'RETIRO', 'INGRESO', 'PROPINA_PAGADA')),
  monto_centavos bigint NOT NULL CHECK (monto_centavos > 0),
  concepto text NOT NULL CHECK (length(trim(concepto)) > 0),
  usuario_id text,
  usuario_nombre text,
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER movimientos_caja_solo_agregar BEFORE UPDATE OR DELETE ON movimientos_caja
  FOR EACH ROW EXECUTE FUNCTION bloquear_cambios();

-- Copia fija del corte con su desglose al cerrar el turno.
ALTER TABLE turnos_caja ADD COLUMN resumen jsonb;

CREATE INDEX ON descuentos (empresa_id);
CREATE INDEX ON movimientos_caja (empresa_id, turno_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['descuentos','movimientos_caja'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY aislamiento_empresa ON %I USING (empresa_id = empresa_actual()) WITH CHECK (empresa_id = empresa_actual())', t);
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON descuentos, movimientos_caja TO hog_rls;
