-- ============================================================================
-- MIGRACIÓN 003: FACTURACIÓN ELECTRÓNICA SIFEN / SIFENDE (MULTI-TENANT SAAS)
-- ============================================================================
-- Prepara `empresas`, credenciales aisladas y `facturas` para operar con
-- Sifende (Sandbox / Test / Producción) sin exponer API keys al frontend.
-- ============================================================================

BEGIN;

-- ─── 1. CAMPOS DE CONFIGURACIÓN SIFEN EN `public.empresas` ───────────────────
ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS sifen_habilitado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sifen_ambiente TEXT NOT NULL DEFAULT 'sandbox',
  ADD COLUMN IF NOT EXISTS sifen_establecimiento SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS sifen_punto_expedicion SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS sifen_api_key_configurada BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'empresas_sifen_ambiente_check'
  ) THEN
    ALTER TABLE public.empresas
      ADD CONSTRAINT empresas_sifen_ambiente_check
      CHECK (sifen_ambiente IN ('sandbox', 'test', 'prod'));
  END IF;
END $$;

-- ─── 2. TABLA PRIVADA DE CREDENCIALES SIFEN POR EMPRESA ───────────────────────
-- RLS activado SIN políticas públicas/authenticated: solo `service_role`
-- (Edge Functions) puede leer o escribir la API Key de Sifende.
CREATE TABLE IF NOT EXISTS public.empresa_sifen_credenciales (
  empresa_id UUID PRIMARY KEY REFERENCES public.empresas(id) ON DELETE CASCADE,
  api_key TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.empresa_sifen_credenciales ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sin acceso directo cliente a credenciales sifen" ON public.empresa_sifen_credenciales;

-- ─── 3. COLUMNAS DE DOCUMENTO ELECTRÓNICO (DE / CDC / KUDE) EN `facturas` ────
ALTER TABLE public.facturas
  ADD COLUMN IF NOT EXISTS cdc TEXT,
  ADD COLUMN IF NOT EXISTS estado_sifen TEXT NOT NULL DEFAULT 'local',
  ADD COLUMN IF NOT EXISTS sifen_ambiente TEXT,
  ADD COLUMN IF NOT EXISTS sifen_qr_url TEXT,
  ADD COLUMN IF NOT EXISTS sifen_kude_url TEXT,
  ADD COLUMN IF NOT EXISTS sifen_mensaje TEXT,
  ADD COLUMN IF NOT EXISTS sifen_payload JSONB,
  ADD COLUMN IF NOT EXISTS sifen_respuesta JSONB,
  ADD COLUMN IF NOT EXISTS sifen_emitido_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_facturas_cdc ON public.facturas (cdc) WHERE cdc IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_facturas_estado_sifen ON public.facturas (estado_sifen);

-- ─── 4. FUNCIÓN SQL HELPER PARA CONFIGURAR UN CLIENTE EN 1 COMANDO ───────────
-- Permite configurar rápido desde SQL Editor los datos SIFEN de una empresa nueva:
--   SELECT public.configurar_sifen_empresa(
--     '00000000-0000-0000-0000-000000000001'::uuid,
--     true, 'sandbox', 1, 1, 'sk_sandbox_...'
--   );
CREATE OR REPLACE FUNCTION public.configurar_sifen_empresa(
  p_empresa_id UUID,
  p_habilitado BOOLEAN DEFAULT true,
  p_ambiente TEXT DEFAULT 'sandbox',
  p_establecimiento SMALLINT DEFAULT 1,
  p_punto_expedicion SMALLINT DEFAULT 1,
  p_api_key TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_ambiente NOT IN ('sandbox', 'test', 'prod') THEN
    RAISE EXCEPTION 'Ambiente SIFEN inválido: %. Usa sandbox, test o prod.', p_ambiente;
  END IF;

  IF p_api_key IS NOT NULL AND length(trim(p_api_key)) > 0 THEN
    INSERT INTO public.empresa_sifen_credenciales (empresa_id, api_key, updated_at)
    VALUES (p_empresa_id, trim(p_api_key), now())
    ON CONFLICT (empresa_id) DO UPDATE
    SET api_key = EXCLUDED.api_key,
        updated_at = now();
  END IF;

  UPDATE public.empresas
  SET sifen_habilitado = p_habilitado,
      sifen_ambiente = p_ambiente,
      sifen_establecimiento = COALESCE(p_establecimiento, 1),
      sifen_punto_expedicion = COALESCE(p_punto_expedicion, 1),
      sifen_api_key_configurada = EXISTS (
        SELECT 1 FROM public.empresa_sifen_credenciales c WHERE c.empresa_id = p_empresa_id
      ),
      updated_at = now()
  WHERE id = p_empresa_id;
END;
$$;

COMMIT;
