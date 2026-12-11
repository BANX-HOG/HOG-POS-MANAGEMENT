-- Núcleo multiempresa: cada fila de negocio pertenece a una empresa (empresa_id)
-- y la seguridad por filas (RLS) impide ver datos de otra empresa.
-- La empresa activa se toma de la configuración de sesión app.empresa_id,
-- que el backend fija en cada petición a partir del usuario autenticado.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION empresa_actual() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.empresa_id', true), '')::uuid
$$;

CREATE TABLE empresas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL,
  rfc text,
  giro text NOT NULL DEFAULT 'GENERAL'
    CHECK (giro IN ('GENERAL', 'RESTAURANTE', 'RETAIL', 'SERVICIOS', 'EN_LINEA')),
  plan text NOT NULL DEFAULT 'BASICO',
  creada_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sucursales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  zona_horaria text NOT NULL DEFAULT 'America/Mexico_City',
  latitud numeric(9,6),
  longitud numeric(9,6),
  radio_geocerca_m integer NOT NULL DEFAULT 100,
  creada_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE miembros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL,
  rol text NOT NULL CHECK (rol IN ('DUENO', 'ADMIN', 'GERENTE', 'CAJERO', 'EMPLEADO')),
  UNIQUE (empresa_id, usuario_id)
);

CREATE TABLE productos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  sku text,
  nombre text NOT NULL,
  precio_centavos bigint NOT NULL CHECK (precio_centavos >= 0),
  activo boolean NOT NULL DEFAULT true,
  UNIQUE (empresa_id, sku)
);

CREATE TABLE ventas (
  id uuid PRIMARY KEY, -- generado en el POS para poder vender sin conexión
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  sucursal_id uuid NOT NULL REFERENCES sucursales(id),
  total_centavos bigint NOT NULL CHECK (total_centavos >= 0),
  moneda text NOT NULL DEFAULT 'MXN' CHECK (moneda IN ('MXN', 'USD')),
  estado text NOT NULL DEFAULT 'ABIERTA' CHECK (estado IN ('ABIERTA', 'PAGADA', 'CANCELADA')),
  creada_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cobros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  venta_id uuid NOT NULL REFERENCES ventas(id),
  idempotency_key text NOT NULL,
  proveedor text NOT NULL,
  metodo text NOT NULL CHECK (metodo IN ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'QR')),
  monto_centavos bigint NOT NULL CHECK (monto_centavos > 0),
  estado text NOT NULL CHECK (estado IN ('PENDIENTE', 'APROBADO', 'RECHAZADO', 'CANCELADO')),
  id_proveedor text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, idempotency_key)
);

-- Registro electrónico de jornada (LFT art. 132 fr. XXXIV). Solo se agrega, nunca se edita.
CREATE TABLE registros_jornada (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  sucursal_id uuid NOT NULL REFERENCES sucursales(id),
  miembro_id uuid NOT NULL REFERENCES miembros(id),
  tipo text NOT NULL CHECK (tipo IN ('ENTRADA', 'SALIDA')),
  registrado_en timestamptz NOT NULL DEFAULT now(),
  latitud numeric(9,6),
  longitud numeric(9,6),
  verificacion text NOT NULL DEFAULT 'NINGUNA' CHECK (verificacion IN ('NINGUNA', 'ROSTRO', 'PIN'))
);

CREATE TABLE bitacora (
  id bigserial PRIMARY KEY,
  empresa_id uuid REFERENCES empresas(id) ON DELETE CASCADE,
  usuario_id uuid,
  accion text NOT NULL,
  detalle jsonb NOT NULL DEFAULT '{}',
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON sucursales (empresa_id);
CREATE INDEX ON productos (empresa_id);
CREATE INDEX ON ventas (empresa_id, creada_en);
CREATE INDEX ON cobros (empresa_id, venta_id);
CREATE INDEX ON registros_jornada (empresa_id, miembro_id, registrado_en);
CREATE INDEX ON bitacora (empresa_id, creado_en);

-- Seguridad por filas: una política por tabla con empresa_id.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sucursales','miembros','productos','ventas','cobros','registros_jornada','bitacora'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY aislamiento_empresa ON %I USING (empresa_id = empresa_actual()) WITH CHECK (empresa_id = empresa_actual())', t);
  END LOOP;
END $$;

ALTER TABLE empresas ENABLE ROW LEVEL SECURITY;
ALTER TABLE empresas FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_empresa ON empresas USING (id = empresa_actual());

-- El registro de jornada no se puede modificar ni borrar.
CREATE OR REPLACE FUNCTION bloquear_cambios() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Los registros de jornada no se pueden modificar ni borrar';
END $$;
CREATE TRIGGER jornada_solo_agregar BEFORE UPDATE OR DELETE ON registros_jornada
  FOR EACH ROW EXECUTE FUNCTION bloquear_cambios();
