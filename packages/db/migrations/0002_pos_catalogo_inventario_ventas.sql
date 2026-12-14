-- Módulo POS: catálogo, recetas, inventario por sucursal, turnos de caja y detalle de ventas.
-- Montos en centavos. Cantidades con 3 decimales (kg, litros, piezas).
-- Tasas de IVA en puntos base: 1600 = 16%, 800 = 8% (frontera), 0 = tasa cero.

-- Mensaje genérico para todas las tablas de solo agregar.
CREATE OR REPLACE FUNCTION bloquear_cambios() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Los registros de % no se pueden modificar ni borrar', TG_TABLE_NAME;
END $$;

CREATE TABLE categorias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  orden integer NOT NULL DEFAULT 0,
  UNIQUE (empresa_id, nombre)
);

ALTER TABLE productos
  ADD COLUMN categoria_id uuid REFERENCES categorias(id),
  ADD COLUMN tipo text NOT NULL DEFAULT 'PRODUCTO' CHECK (tipo IN ('PRODUCTO', 'SERVICIO', 'RECETA', 'INSUMO')),
  ADD COLUMN codigo_barras text,
  ADD COLUMN unidad text NOT NULL DEFAULT 'PIEZA' CHECK (unidad IN ('PIEZA', 'KG', 'LITRO', 'SERVICIO')),
  ADD COLUMN tasa_iva_bp integer NOT NULL DEFAULT 1600 CHECK (tasa_iva_bp IN (0, 800, 1600)),
  ADD COLUMN precio_incluye_iva boolean NOT NULL DEFAULT true,
  ADD COLUMN controla_inventario boolean NOT NULL DEFAULT true,
  ADD COLUMN clave_sat_producto text,
  ADD COLUMN clave_sat_unidad text,
  ADD COLUMN costo_centavos bigint CHECK (costo_centavos >= 0);
CREATE UNIQUE INDEX productos_codigo_barras ON productos (empresa_id, codigo_barras) WHERE codigo_barras IS NOT NULL;

-- Receta: un producto vendido descuenta insumos (restaurantes, cafeterías).
CREATE TABLE recetas (
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  producto_id uuid NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  insumo_id uuid NOT NULL REFERENCES productos(id),
  cantidad numeric(14,3) NOT NULL CHECK (cantidad > 0),
  PRIMARY KEY (producto_id, insumo_id),
  CHECK (producto_id <> insumo_id)
);

CREATE TABLE existencias (
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  sucursal_id uuid NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
  producto_id uuid NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  cantidad numeric(14,3) NOT NULL DEFAULT 0,
  minimo numeric(14,3) NOT NULL DEFAULT 0,
  PRIMARY KEY (sucursal_id, producto_id)
);

-- Kardex: solo se agrega. Las existencias se actualizan por trigger.
CREATE TABLE movimientos_inventario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  sucursal_id uuid NOT NULL REFERENCES sucursales(id),
  producto_id uuid NOT NULL REFERENCES productos(id),
  tipo text NOT NULL CHECK (tipo IN ('ENTRADA', 'VENTA', 'MERMA', 'AJUSTE', 'TRASPASO_SALIDA', 'TRASPASO_ENTRADA', 'CANCELACION')),
  cantidad numeric(14,3) NOT NULL CHECK (cantidad <> 0), -- positiva entra, negativa sale
  costo_unitario_centavos bigint,
  venta_id uuid,
  motivo text,
  usuario_id uuid,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION aplicar_movimiento_inventario() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO existencias (empresa_id, sucursal_id, producto_id, cantidad)
  VALUES (NEW.empresa_id, NEW.sucursal_id, NEW.producto_id, NEW.cantidad)
  ON CONFLICT (sucursal_id, producto_id)
  DO UPDATE SET cantidad = existencias.cantidad + EXCLUDED.cantidad;
  RETURN NEW;
END $$;
CREATE TRIGGER movimiento_actualiza_existencia AFTER INSERT ON movimientos_inventario
  FOR EACH ROW EXECUTE FUNCTION aplicar_movimiento_inventario();
CREATE TRIGGER movimientos_solo_agregar BEFORE UPDATE OR DELETE ON movimientos_inventario
  FOR EACH ROW EXECUTE FUNCTION bloquear_cambios();

CREATE TABLE turnos_caja (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  sucursal_id uuid NOT NULL REFERENCES sucursales(id),
  caja text NOT NULL DEFAULT 'Caja 1',
  abierto_por uuid NOT NULL,
  abierto_en timestamptz NOT NULL DEFAULT now(),
  fondo_inicial_centavos bigint NOT NULL DEFAULT 0 CHECK (fondo_inicial_centavos >= 0),
  cerrado_por uuid,
  cerrado_en timestamptz,
  efectivo_esperado_centavos bigint,
  efectivo_contado_centavos bigint,
  estado text NOT NULL DEFAULT 'ABIERTO' CHECK (estado IN ('ABIERTO', 'CERRADO'))
);
CREATE UNIQUE INDEX un_turno_abierto_por_caja ON turnos_caja (sucursal_id, caja) WHERE estado = 'ABIERTO';

-- Folio consecutivo por sucursal, asignado al llegar la venta al servidor
-- (el POS puede crear ventas sin conexión con su propio uuid).
CREATE TABLE folios_sucursal (
  sucursal_id uuid PRIMARY KEY REFERENCES sucursales(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  ultimo bigint NOT NULL DEFAULT 0
);

ALTER TABLE ventas
  ADD COLUMN turno_id uuid REFERENCES turnos_caja(id),
  ADD COLUMN folio bigint,
  ADD COLUMN subtotal_centavos bigint NOT NULL DEFAULT 0,
  ADD COLUMN descuento_centavos bigint NOT NULL DEFAULT 0,
  ADD COLUMN iva_centavos bigint NOT NULL DEFAULT 0,
  ADD COLUMN propina_centavos bigint NOT NULL DEFAULT 0 CHECK (propina_centavos >= 0),
  ADD COLUMN vendedor_id uuid,
  ADD COLUMN creada_en_dispositivo timestamptz;
CREATE UNIQUE INDEX ventas_folio ON ventas (sucursal_id, folio) WHERE folio IS NOT NULL;

CREATE OR REPLACE FUNCTION asignar_folio_venta() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.folio IS NULL THEN
    INSERT INTO folios_sucursal (sucursal_id, empresa_id, ultimo) VALUES (NEW.sucursal_id, NEW.empresa_id, 1)
    ON CONFLICT (sucursal_id) DO UPDATE SET ultimo = folios_sucursal.ultimo + 1
    RETURNING ultimo INTO NEW.folio;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER venta_folio BEFORE INSERT ON ventas FOR EACH ROW EXECUTE FUNCTION asignar_folio_venta();

CREATE TABLE venta_partidas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  venta_id uuid NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  producto_id uuid REFERENCES productos(id),
  descripcion text NOT NULL,
  cantidad numeric(14,3) NOT NULL CHECK (cantidad > 0),
  precio_unitario_centavos bigint NOT NULL CHECK (precio_unitario_centavos >= 0),
  precio_incluye_iva boolean NOT NULL,
  tasa_iva_bp integer NOT NULL CHECK (tasa_iva_bp IN (0, 800, 1600)),
  descuento_centavos bigint NOT NULL DEFAULT 0 CHECK (descuento_centavos >= 0),
  subtotal_centavos bigint NOT NULL,
  iva_centavos bigint NOT NULL,
  total_centavos bigint NOT NULL
);

CREATE INDEX ON categorias (empresa_id);
CREATE INDEX ON recetas (empresa_id);
CREATE INDEX ON existencias (empresa_id);
CREATE INDEX ON movimientos_inventario (empresa_id, sucursal_id, producto_id, creado_en);
CREATE INDEX ON turnos_caja (empresa_id, sucursal_id, abierto_en);
CREATE INDEX ON venta_partidas (empresa_id, venta_id);
CREATE INDEX ON ventas (empresa_id, turno_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['categorias','recetas','existencias','movimientos_inventario','turnos_caja','folios_sucursal','venta_partidas'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY aislamiento_empresa ON %I USING (empresa_id = empresa_actual()) WITH CHECK (empresa_id = empresa_actual())', t);
  END LOOP;
END $$;
