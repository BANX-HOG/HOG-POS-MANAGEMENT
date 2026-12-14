-- Checador: evidencia de ubicación en cada registro de jornada.
ALTER TABLE registros_jornada
  ADD COLUMN precision_m integer,
  ADD COLUMN geocerca text NOT NULL DEFAULT 'SIN_GEOCERCA'
    CHECK (geocerca IN ('DENTRO', 'FUERA', 'SIN_GEOCERCA', 'SIN_UBICACION')),
  ADD COLUMN distancia_m integer,
  ADD COLUMN origen text NOT NULL DEFAULT 'APP' CHECK (origen IN ('APP', 'WEB', 'KIOSCO'));

-- Política de la empresa: si se rechazan las checadas fuera de la geocerca.
ALTER TABLE empresas ADD COLUMN checador_exige_geocerca boolean NOT NULL DEFAULT false;
