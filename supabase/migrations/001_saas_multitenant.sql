-- ============================================================================
-- MIGRACIÓN SAAS MULTI-TENANT — TakeOrders (Supabase / PostgreSQL)
-- Planes: 1 = Basico | 2 = Intermedio | 3 = Full
-- ============================================================================
-- Qué hace este script de forma segura e idempotente (sin perder datos actuales):
--   1. Crea `public.planes` con los 3 planes [Basico, Intermedio, Full] y sus límites/features.
--   2. Crea `public.empresas` (tenants) con datos fiscales, branding y suscripción.
--   3. Inserta una empresa por defecto (con los datos actuales) para migrar tus registros existentes.
--   4. Agrega `empresa_id` (FK a `public.empresas`) a todas las tablas operativas y migra datos.
--   5. Crea triggers automáticos para asignar `empresa_id` en INSERT si el front no lo envía todavía.
--   6. Activa RLS (Row Level Security) con aislamiento estricto por `empresa_id`
--      (elimina todas las alertas CRITICAL de Supabase y aísla cada cliente SaaS).
-- ============================================================================

BEGIN;

-- ─── 1. TABLA DE PLANES SAAS ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.planes (
  id SMALLINT PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,          -- 'basico' | 'intermedio' | 'full'
  nombre TEXT NOT NULL,                 -- 'Basico' | 'Intermedio' | 'Full'
  descripcion TEXT,
  precio_mensual_gs INTEGER NOT NULL DEFAULT 0,
  max_sucursales SMALLINT NOT NULL DEFAULT 1,
  max_usuarios SMALLINT,                -- NULL = ilimitados
  -- Feature flags del SaaS
  modulo_pos BOOLEAN NOT NULL DEFAULT true,
  modulo_cocina BOOLEAN NOT NULL DEFAULT true,
  modulo_facturacion BOOLEAN NOT NULL DEFAULT true,
  modulo_cms BOOLEAN NOT NULL DEFAULT true,
  modulo_delivery BOOLEAN NOT NULL DEFAULT false,
  modulo_personal BOOLEAN NOT NULL DEFAULT false,
  modulo_pagos BOOLEAN NOT NULL DEFAULT false,
  modulo_balance_avanzado BOOLEAN NOT NULL DEFAULT false,
  modulo_multi_sucursal BOOLEAN NOT NULL DEFAULT false,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.planes (
  id, codigo, nombre, descripcion, precio_mensual_gs,
  max_sucursales, max_usuarios,
  modulo_pos, modulo_cocina, modulo_facturacion, modulo_cms,
  modulo_delivery, modulo_personal, modulo_pagos,
  modulo_balance_avanzado, modulo_multi_sucursal
) VALUES
  (
    1, 'basico', 'Basico',
    'POS de Caja, Pantalla de Cocina (KDS), Facturación con RUC y CMS de Menú para 1 local.',
    250000, 1, 3,
    true, true, true, true,
    false, false, false,
    false, false
  ),
  (
    2, 'intermedio', 'Intermedio',
    'Incluye todo lo del plan Básico más Delivery, Gestión de Personal, Pagos a Proveedores y Balance con Arqueo de Caja.',
    400000, 1, NULL,
    true, true, true, true,
    true, true, true,
    true, false
  ),
  (
    3, 'full', 'Full',
    'Gestión integral multi-sucursal con consolidado financiero global, usuarios ilimitados y soporte prioritario.',
    550000, 3, NULL,
    true, true, true, true,
    true, true, true,
    true, true
  )
ON CONFLICT (id) DO UPDATE SET
  codigo = EXCLUDED.codigo,
  nombre = EXCLUDED.nombre,
  descripcion = EXCLUDED.descripcion,
  precio_mensual_gs = EXCLUDED.precio_mensual_gs,
  max_sucursales = EXCLUDED.max_sucursales,
  max_usuarios = EXCLUDED.max_usuarios,
  modulo_pos = EXCLUDED.modulo_pos,
  modulo_cocina = EXCLUDED.modulo_cocina,
  modulo_facturacion = EXCLUDED.modulo_facturacion,
  modulo_cms = EXCLUDED.modulo_cms,
  modulo_delivery = EXCLUDED.modulo_delivery,
  modulo_personal = EXCLUDED.modulo_personal,
  modulo_pagos = EXCLUDED.modulo_pagos,
  modulo_balance_avanzado = EXCLUDED.modulo_balance_avanzado,
  modulo_multi_sucursal = EXCLUDED.modulo_multi_sucursal;

-- ─── 2. TABLA DE EMPRESAS (TENANTS) ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.empresas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_fantasia TEXT NOT NULL,
  razon_social TEXT NOT NULL,
  ruc TEXT NOT NULL,
  actividad TEXT DEFAULT 'Venta de Comidas Rápidas y Bebidas',
  direccion TEXT,
  telefono TEXT,
  timbrado TEXT,
  vigencia_timbrado TEXT,
  logo_url TEXT,
  -- Suscripción SaaS
  plan_id SMALLINT NOT NULL DEFAULT 3 REFERENCES public.planes(id),
  estado_suscripcion TEXT NOT NULL DEFAULT 'activo'
    CHECK (estado_suscripcion IN ('trial', 'activo', 'suspendido', 'vencido')),
  fecha_inicio_suscripcion DATE NOT NULL DEFAULT CURRENT_DATE,
  fecha_vencimiento DATE,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Crear empresa inicial por defecto si todavía no existe ninguna
INSERT INTO public.empresas (
  id,
  nombre_fantasia,
  razon_social,
  ruc,
  actividad,
  direccion,
  telefono,
  timbrado,
  vigencia_timbrado,
  plan_id,
  estado_suscripcion
)
SELECT
  '00000000-0000-0000-0000-000000000001'::uuid,
  'SMASH BURGERS',
  'Kings Solutions S.A.',
  '80084920-3',
  'Venta de Comidas Rápidas y Bebidas',
  'Av. Mariscal López c/ San Martín, Asunción',
  '(021) 600-789',
  '16892401',
  'Desde: 01/01/2026 · Hasta: 31/12/2026',
  3, -- Plan Full por defecto para la cuenta principal / demo
  'activo'
WHERE NOT EXISTS (SELECT 1 FROM public.empresas);

-- ─── 3. AGREGAR empresa_id A TODAS LAS TABLAS OPERATIVAS ─────────────────────
DO $$
DECLARE
  v_empresa_default UUID;
  t TEXT;
  tablas TEXT[] := ARRAY[
    'usuarios',
    'sucursales',
    'categorias',
    'productos',
    'pedidos',
    'detalle_pedido',
    'empleados',
    'proveedores',
    'pagos_salarios',
    'pagos_proveedores',
    'facturas'
  ];
BEGIN
  SELECT id INTO v_empresa_default FROM public.empresas ORDER BY created_at ASC LIMIT 1;

  FOREACH t IN ARRAY tablas LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      -- Agregar columna empresa_id si no existe
      EXECUTE format(
        'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS empresa_id UUID REFERENCES public.empresas(id) ON DELETE RESTRICT;',
        t
      );

      -- Backfill: asignar empresa por defecto a todos los registros existentes
      EXECUTE format(
        'UPDATE public.%I SET empresa_id = $1 WHERE empresa_id IS NULL;',
        t
      ) USING v_empresa_default;

      -- Índice para rendimiento de consultas y políticas RLS
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_%I_empresa_id ON public.%I (empresa_id);',
        t, t
      );
    END IF;
  END LOOP;
END $$;

-- ─── 4. FUNCIONES HELPER DE SESIÓN MULTI-TENANT (SECURITY DEFINER) ───────────
-- Devuelven empresa_id y rol_id del usuario autenticado evitando recursión en RLS.

CREATE OR REPLACE FUNCTION public.get_my_empresa_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.empresa_id
  FROM public.usuarios u
  WHERE u.id = auth.uid()
     OR (
       auth.jwt() ->> 'email' IS NOT NULL
       AND lower(u.email) = lower(auth.jwt() ->> 'email')
     )
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_rol_id()
RETURNS SMALLINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.rol_id
  FROM public.usuarios u
  WHERE u.id = auth.uid()
     OR (
       auth.jwt() ->> 'email' IS NOT NULL
       AND lower(u.email) = lower(auth.jwt() ->> 'email')
     )
  LIMIT 1;
$$;

-- Verifica si la empresa actual tiene suscripción vigente (trial o activo)
CREATE OR REPLACE FUNCTION public.is_my_empresa_active()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT e.activo
        AND e.estado_suscripcion IN ('trial', 'activo')
        AND (e.fecha_vencimiento IS NULL OR e.fecha_vencimiento >= CURRENT_DATE)
      FROM public.empresas e
      WHERE e.id = public.get_my_empresa_id()
      LIMIT 1
    ),
    false
  );
$$;

-- ─── 5. TRIGGER AUTOMÁTICO PARA ASIGNAR empresa_id EN INSERTS ────────────────
-- Garantiza que cualquier INSERT desde el front (incluso antes de actualizar el front)
-- quede guardado automáticamente con el `empresa_id` del usuario logueado.

CREATE OR REPLACE FUNCTION public.set_empresa_id_from_auth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.empresa_id IS NULL THEN
    NEW.empresa_id := public.get_my_empresa_id();
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t TEXT;
  tablas TEXT[] := ARRAY[
    'sucursales',
    'categorias',
    'productos',
    'pedidos',
    'detalle_pedido',
    'empleados',
    'proveedores',
    'pagos_salarios',
    'pagos_proveedores',
    'facturas'
  ];
BEGIN
  FOREACH t IN ARRAY tablas LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_set_empresa_id_%I ON public.%I;', t, t);
      EXECUTE format(
        'CREATE TRIGGER trg_set_empresa_id_%I BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_empresa_id_from_auth();',
        t, t
      );
    END IF;
  END LOOP;
END $$;

-- ─── 6. ACTIVAR RLS Y POLÍTICAS DE AISLAMIENTO MULTI-TENANT ──────────────────

-- 6.1 Catálogos globales de solo lectura para autenticados: `roles` y `planes`
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lectura roles autenticados" ON public.roles;
CREATE POLICY "Lectura roles autenticados"
  ON public.roles FOR SELECT
  TO authenticated
  USING (true);

ALTER TABLE public.planes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lectura planes autenticados" ON public.planes;
CREATE POLICY "Lectura planes autenticados"
  ON public.planes FOR SELECT
  TO authenticated
  USING (true);

-- 6.2 Tabla `empresas`: cada usuario ve solo su empresa; solo Admin/SuperAdmin (rol_id 1 o 2) puede editarla
ALTER TABLE public.empresas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Ver propia empresa" ON public.empresas;
CREATE POLICY "Ver propia empresa"
  ON public.empresas FOR SELECT
  TO authenticated
  USING (id = public.get_my_empresa_id());

DROP POLICY IF EXISTS "Actualizar propia empresa (Admin)" ON public.empresas;
CREATE POLICY "Actualizar propia empresa (Admin)"
  ON public.empresas FOR UPDATE
  TO authenticated
  USING (id = public.get_my_empresa_id() AND public.get_my_rol_id() IN (1, 2))
  WITH CHECK (id = public.get_my_empresa_id() AND public.get_my_rol_id() IN (1, 2));

-- 6.3 Tabla `usuarios`: cada usuario ve los usuarios de su empresa (y su propio perfil)
ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Ver usuarios de mi empresa" ON public.usuarios;
CREATE POLICY "Ver usuarios de mi empresa"
  ON public.usuarios FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR (auth.jwt() ->> 'email' IS NOT NULL AND lower(email) = lower(auth.jwt() ->> 'email'))
    OR empresa_id = public.get_my_empresa_id()
  );

DROP POLICY IF EXISTS "Gestionar usuarios de mi empresa (Admin)" ON public.usuarios;
CREATE POLICY "Gestionar usuarios de mi empresa (Admin)"
  ON public.usuarios FOR ALL
  TO authenticated
  USING (empresa_id = public.get_my_empresa_id() AND public.get_my_rol_id() IN (1, 2))
  WITH CHECK (empresa_id = public.get_my_empresa_id() AND public.get_my_rol_id() IN (1, 2));

-- 6.4 Tablas operativas: aislamiento estricto por `empresa_id`
DO $$
DECLARE
  t TEXT;
  tablas TEXT[] := ARRAY[
    'sucursales',
    'categorias',
    'productos',
    'pedidos',
    'detalle_pedido',
    'empleados',
    'proveedores',
    'pagos_salarios',
    'pagos_proveedores',
    'facturas'
  ];
BEGIN
  FOREACH t IN ARRAY tablas LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
      EXECUTE format('DROP POLICY IF EXISTS "Acceso total autenticados" ON public.%I;', t);
      EXECUTE format('DROP POLICY IF EXISTS "Aislamiento SaaS por empresa" ON public.%I;', t);

      EXECUTE format(
        'CREATE POLICY "Aislamiento SaaS por empresa" ON public.%I
           FOR ALL
           TO authenticated
           USING (empresa_id = public.get_my_empresa_id())
           WITH CHECK (empresa_id = public.get_my_empresa_id());',
        t
      );
    END IF;
  END LOOP;
END $$;

-- ─── 7. FUNCIÓN RPC PARA DAR DE ALTA UN NUEVO CLIENTE SAAS (ONBOARDING) ──────
-- Te permite crear una nueva empresa + sucursal principal desde SQL o un panel SuperAdmin en 1 llamada.

CREATE OR REPLACE FUNCTION public.crear_empresa_saas(
  p_nombre_fantasia TEXT,
  p_razon_social TEXT,
  p_ruc TEXT,
  p_plan_codigo TEXT DEFAULT 'intermedio',
  p_sucursal_nombre TEXT DEFAULT 'Casa Central',
  p_direccion TEXT DEFAULT NULL,
  p_telefono TEXT DEFAULT NULL,
  p_timbrado TEXT DEFAULT NULL,
  p_vigencia_timbrado TEXT DEFAULT NULL
)
RETURNS TABLE (empresa_id UUID, sucursal_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_id SMALLINT;
  v_empresa_id UUID;
  v_sucursal_id UUID;
BEGIN
  SELECT id INTO v_plan_id
  FROM public.planes
  WHERE lower(codigo) = lower(trim(p_plan_codigo))
  LIMIT 1;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Plan inválido: %. Valores permitidos: basico, intermedio, full', p_plan_codigo;
  END IF;

  INSERT INTO public.empresas (
    nombre_fantasia,
    razon_social,
    ruc,
    direccion,
    telefono,
    timbrado,
    vigencia_timbrado,
    plan_id,
    estado_suscripcion
  ) VALUES (
    trim(p_nombre_fantasia),
    trim(p_razon_social),
    trim(p_ruc),
    p_direccion,
    p_telefono,
    p_timbrado,
    p_vigencia_timbrado,
    v_plan_id,
    'activo'
  )
  RETURNING id INTO v_empresa_id;

  INSERT INTO public.sucursales (nombre, direccion, empresa_id)
  VALUES (trim(p_sucursal_nombre), p_direccion, v_empresa_id)
  RETURNING id INTO v_sucursal_id;

  RETURN QUERY SELECT v_empresa_id, v_sucursal_id;
END;
$$;

COMMIT;
