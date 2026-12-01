-- ============================================================================
-- MIGRACIÓN 002: Columna `activo` en `public.usuarios` para suspender accesos
-- ============================================================================
-- Permite que un Admin/SuperAdmin desactive la cuenta de un empleado sin borrar
-- su historial de pedidos o facturas.

ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT true;

-- Asegurar que los usuarios existentes estén activos
UPDATE public.usuarios SET activo = true WHERE activo IS NULL;
