-- Autenticación (Better Auth, la misma librería que usa AWS Amplify) y rol con RLS para la app.

-- Tablas de Better Auth 1.7 (generadas con getMigrations). No llevan RLS: solo las usa la librería.
create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create table "session" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);
create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);
create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create index "session_userId_idx" on "session" ("userId");
create index "account_userId_idx" on "account" ("userId");
create index "verification_identifier_idx" on "verification" ("identifier");

-- Los ids de usuario de Better Auth son texto.
ALTER TABLE miembros ALTER COLUMN usuario_id TYPE text USING usuario_id::text;
ALTER TABLE turnos_caja ALTER COLUMN abierto_por TYPE text USING abierto_por::text;
ALTER TABLE turnos_caja ALTER COLUMN cerrado_por TYPE text USING cerrado_por::text;
ALTER TABLE ventas ALTER COLUMN vendedor_id TYPE text USING vendedor_id::text;
ALTER TABLE movimientos_inventario ALTER COLUMN usuario_id TYPE text USING usuario_id::text;
ALTER TABLE bitacora ALTER COLUMN usuario_id TYPE text USING usuario_id::text;
CREATE INDEX ON miembros (usuario_id);

-- Rol sin login que la app asume en cada transacción (SET LOCAL ROLE hog_rls).
-- No es dueño de las tablas, así que las políticas RLS siempre aplican.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hog_rls') THEN
    CREATE ROLE hog_rls NOLOGIN;
  END IF;
END $$;
GRANT hog_rls TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO hog_rls;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  empresas, sucursales, miembros, productos, ventas, cobros, registros_jornada, bitacora,
  categorias, recetas, existencias, movimientos_inventario, turnos_caja, folios_sucursal, venta_partidas
  TO hog_rls;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO hog_rls;

-- Empresas a las que pertenece un usuario (cruza empresas, por eso SECURITY DEFINER).
CREATE OR REPLACE FUNCTION empresas_de_usuario(p_usuario text)
RETURNS TABLE (empresa_id uuid, nombre text, giro text, rol text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.id, e.nombre, e.giro, m.rol
  FROM miembros m JOIN empresas e ON e.id = m.empresa_id
  WHERE m.usuario_id = p_usuario
  ORDER BY e.creada_en
$$;

-- Alta de una empresa nueva con su primera sucursal y el usuario como dueño.
CREATE OR REPLACE FUNCTION crear_empresa_con_dueno(p_usuario text, p_nombre text, p_giro text, p_sucursal text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_empresa uuid;
BEGIN
  IF coalesce(trim(p_nombre), '') = '' THEN RAISE EXCEPTION 'El nombre de la empresa es obligatorio'; END IF;
  INSERT INTO empresas (nombre, giro) VALUES (trim(p_nombre), p_giro) RETURNING id INTO v_empresa;
  INSERT INTO sucursales (empresa_id, nombre) VALUES (v_empresa, coalesce(nullif(trim(p_sucursal), ''), 'Principal'));
  INSERT INTO miembros (empresa_id, usuario_id, rol) VALUES (v_empresa, p_usuario, 'DUENO');
  INSERT INTO bitacora (empresa_id, usuario_id, accion) VALUES (v_empresa, p_usuario, 'EMPRESA_CREADA');
  RETURN v_empresa;
END $$;

REVOKE ALL ON FUNCTION empresas_de_usuario(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION crear_empresa_con_dueno(text, text, text, text) FROM PUBLIC;
