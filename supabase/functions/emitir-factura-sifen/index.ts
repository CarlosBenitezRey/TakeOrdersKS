// Supabase Edge Function: emitir-factura-sifen
// Conecta TakeOrders (Multi-Tenant SaaS) con la API de Sifende (https://api.sifende.com.py)
// sin exponer nunca las API Keys (sk_sandbox_ / sk_test_ / sk_live_) al frontend.
//
// Despliegue:
//   supabase functions deploy emitir-factura-sifen --no-verify-jwt
// Secret opcional para pruebas globales en Sandbox:
//   SIFENDE_SANDBOX_API_KEY=sk_sandbox_...

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SIFENDE_BASE_URL = 'https://api.sifende.com.py/api/v1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function mapMetodoPagoToSifende(metodoPago?: string | null): string {
  const m = (metodoPago || 'efectivo').toLowerCase().trim();
  if (m === 'transferencia' || m === 'qr') return 'TRANSFERENCIA';
  if (m === 'tarjeta') return 'TARJETA_DE_CREDITO';
  if (m === 'cheque') return 'CHEQUE';
  return 'EFECTIVO';
}

function mapReceptorSifende(factura: any) {
  const rawRuc = String(factura?.cliente_ruc || '').trim();
  const nombre = String(factura?.cliente_nombre || '').trim();
  const isGenericRuc = !rawRuc || rawRuc === '44444401-7' || rawRuc === '0';

  const rucMatch = rawRuc.match(/^(\d{1,8})-(\d)$/);
  if (!isGenericRuc && rucMatch) {
    const numeroDocumento = rucMatch[1];
    const digitoVerificador = rucMatch[2];
    const esJuridica = numeroDocumento.length >= 8 && numeroDocumento.startsWith('8');

    return {
      tipoContribuyente: 'CONTRIBUYENTE',
      tipoOperacion: 'B2B',
      tipoContribuyenteReceptor: esJuridica ? 'PERSONA_JURIDICA' : 'PERSONA_FISICA',
      numeroDocumento,
      digitoVerificador,
      nombreRazonSocial: nombre || 'Contribuyente',
      pais: 'PRY',
    };
  }

  return {
    tipoContribuyente: 'NO_CONTRIBUYENTE',
    tipoOperacion: 'B2C',
    tipoDocumento: 'INNOMINADO',
    numeroDocumento: '0',
    nombreRazonSocial: !nombre || nombre === 'Consumidor Final' ? 'Sin Nombre' : nombre,
    pais: 'PRY',
  };
}

function normalizarEstadoSifen(rawEstado?: string | null, httpOk = true): string {
  const e = String(rawEstado || '').toUpperCase().trim();
  if (e.includes('APROB')) return 'aprobado';
  if (e.includes('RECHAZ') || e.includes('ERROR') || e.includes('CANCEL')) return 'rechazado';
  if (e.includes('PEND') || e.includes('PROC') || e.includes('ENVIAD')) return 'pendiente';
  return httpOk ? 'pendiente' : 'error';
}

function extraerDatosRespuestaSifende(resJson: any) {
  const root = resJson?.data || resJson || {};
  const cdc = root.cdc || root.CDC || resJson?.cdc || null;
  const estadoRaw =
    root.estado ||
    root.estadoSifen ||
    root.status ||
    resJson?.estado ||
    resJson?.status ||
    null;
  const qrUrl =
    root.qr ||
    root.qrUrl ||
    root.urlQr ||
    root.qr_url ||
    resJson?.qr ||
    resJson?.qrUrl ||
    null;
  const kudeUrl =
    root.kudeUrl ||
    root.kude_url ||
    root.urlKude ||
    (cdc ? `${SIFENDE_BASE_URL}/documento-electronico/${cdc}/kude` : null);
  const mensaje =
    root.mensaje ||
    root.message ||
    resJson?.message ||
    resJson?.error ||
    null;

  return { cdc, estadoRaw, qrUrl, kudeUrl, mensaje };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Token de autorización faltante' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse({ error: 'Faltan variables de entorno en la función' }, 500);
    }

    // 1. Verificar JWT del usuario autenticado
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: callerAuth },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !callerAuth) {
      return jsonResponse({ error: 'Sesión inválida o expirada' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 2. Obtener perfil y empresa del usuario
    let { data: callerPerfil } = await adminClient
      .from('usuarios')
      .select('id, rol_id, empresa_id, empresas ( * )')
      .eq('id', callerAuth.id)
      .maybeSingle();

    if (!callerPerfil && callerAuth.email) {
      const { data: byEmail } = await adminClient
        .from('usuarios')
        .select('id, rol_id, empresa_id, empresas ( * )')
        .ilike('email', callerAuth.email)
        .maybeSingle();
      callerPerfil = byEmail;
    }

    if (!callerPerfil?.empresa_id) {
      return jsonResponse({ error: 'Usuario sin empresa asignada' }, 403);
    }

    const body = await req.json();
    const action = body?.action || 'emitir';

    // ─── ACCIÓN 1: CONFIGURAR DATOS FISCALES + SIFEN (SOLO ADMIN / SUPERADMIN)
    if (action === 'configurar') {
      if (![1, 2].includes(Number(callerPerfil.rol_id))) {
        return jsonResponse(
          { error: 'Solo los administradores pueden configurar SIFEN' },
          403
        );
      }

      const empresaId = callerPerfil.empresa_id;
      const ambiente = String(body?.sifenAmbiente || 'sandbox').toLowerCase().trim();
      if (!['sandbox', 'test', 'prod'].includes(ambiente)) {
        return jsonResponse({ error: 'Ambiente SIFEN inválido' }, 400);
      }

      const updates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      const camposTexto: Array<[string, string]> = [
        ['nombreFantasia', 'nombre_fantasia'],
        ['razonSocial', 'razon_social'],
        ['ruc', 'ruc'],
        ['actividad', 'actividad'],
        ['direccion', 'direccion'],
        ['telefono', 'telefono'],
        ['timbrado', 'timbrado'],
        ['vigenciaTimbrado', 'vigencia_timbrado'],
      ];

      for (const [bodyKey, dbCol] of camposTexto) {
        if (typeof body?.[bodyKey] === 'string') {
          updates[dbCol] = body[bodyKey].trim();
        }
      }

      if (typeof body?.sifenHabilitado === 'boolean') {
        updates.sifen_habilitado = body.sifenHabilitado;
      }
      updates.sifen_ambiente = ambiente;
      if (body?.sifenEstablecimiento !== undefined) {
        updates.sifen_establecimiento = Math.max(
          1,
          parseInt(String(body.sifenEstablecimiento), 10) || 1
        );
      }
      if (body?.sifenPuntoExpedicion !== undefined) {
        updates.sifen_punto_expedicion = Math.max(
          1,
          parseInt(String(body.sifenPuntoExpedicion), 10) || 1
        );
      }

      const nuevaApiKey = typeof body?.sifenApiKey === 'string' ? body.sifenApiKey.trim() : '';
      if (nuevaApiKey) {
        const { error: credError } = await adminClient
          .from('empresa_sifen_credenciales')
          .upsert(
            {
              empresa_id: empresaId,
              api_key: nuevaApiKey,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'empresa_id' }
          );

        if (credError) {
          return jsonResponse({ error: credError.message }, 400);
        }
        updates.sifen_api_key_configurada = true;
      }

      const { data: empresaActualizada, error: updError } = await adminClient
        .from('empresas')
        .update(updates)
        .eq('id', empresaId)
        .select('*, planes ( * )')
        .single();

      if (updError) {
        return jsonResponse({ error: updError.message }, 400);
      }

      return jsonResponse({ empresa: empresaActualizada }, 200);
    }

    // Obtener API Key de Sifende para la empresa actual
    const empresa = callerPerfil.empresas as any;
    const { data: credencial } = await adminClient
      .from('empresa_sifen_credenciales')
      .select('api_key')
      .eq('empresa_id', callerPerfil.empresa_id)
      .maybeSingle();

    const ambienteEmpresa = (empresa?.sifen_ambiente || 'sandbox').toLowerCase();
    const apiKey =
      credencial?.api_key ||
      (ambienteEmpresa === 'sandbox' ? Deno.env.get('SIFENDE_SANDBOX_API_KEY') ?? '' : '');

    if (!apiKey) {
      return jsonResponse(
        {
          error:
            'No hay una API Key de Sifende configurada para esta empresa. Cargala en Datos Fiscales y SIFEN.',
        },
        400
      );
    }

    // ─── ACCIÓN 2: EMITIR FACTURA ELECTRÓNICA EN SIFENDE ─────────────────────
    if (action === 'emitir') {
      const facturaId = body?.facturaId;
      if (!facturaId) {
        return jsonResponse({ error: 'facturaId es requerido' }, 400);
      }

      const { data: factura, error: facturaError } = await adminClient
        .from('facturas')
        .select(`
          *,
          pedidos (
            id,
            total,
            metodo_pago,
            detalle_pedido (
              cantidad,
              precio,
              productos ( id, nombre )
            )
          )
        `)
        .eq('id', facturaId)
        .maybeSingle();

      if (facturaError || !factura) {
        return jsonResponse({ error: 'Factura no encontrada' }, 404);
      }

      if (factura.empresa_id !== callerPerfil.empresa_id) {
        return jsonResponse({ error: 'Acceso denegado a la factura' }, 403);
      }

      if (factura.cdc && factura.estado_sifen === 'aprobado') {
        return jsonResponse({ factura }, 200);
      }

      // Mapear ítems del pedido (o un ítem único si no hay detalle)
      const detalles = factura.pedidos?.detalle_pedido || [];
      const itemsSifende =
        detalles.length > 0
          ? detalles.map((d: any, idx: number) => ({
              codigo: String(d.productos?.id || `ITEM-${idx + 1}`).slice(0, 20),
              descripcion: String(d.productos?.nombre || 'Producto gastronómico').slice(0, 120),
              cantidad: Number(d.cantidad || 1),
              unidadMedida: 'UNI',
              precioUnitario: Number(d.precio || 0),
              afectacionTributaria: 'GRAVADO',
              tasaIVA: 10,
            }))
          : [
              {
                codigo: `FAC-${factura.numero_factura || '001'}`,
                descripcion: 'Consumición gastronómica',
                cantidad: 1,
                unidadMedida: 'UNI',
                precioUnitario: Number(factura.total || 0),
                afectacionTributaria: 'GRAVADO',
                tasaIVA: 10,
              },
            ];

      const montoTotal = Number(factura.total || 0);
      const sifendePayload = {
        tipoDocumento: 'FACTURA_ELECTRONICA',
        tipoEmision: 'NORMAL',
        numeroEstablecimiento: Number(empresa?.sifen_establecimiento || 1),
        puntoExpedicion: Number(empresa?.sifen_punto_expedicion || 1),
        tipoTransaccion: 'VENTA_MERCADERIA',
        monedaOperacion: 'PYG',
        receptor: mapReceptorSifende(factura),
        items: itemsSifende,
        condicionOperacion:
          String(factura.condicion_venta || 'contado').toUpperCase() === 'CREDITO'
            ? 'CREDITO'
            : 'CONTADO',
        pagos: [
          {
            tipoPago: mapMetodoPagoToSifende(factura.metodo_pago),
            montoPago: montoTotal,
            monedaPago: 'PYG',
          },
        ],
      };

      const sifendeRes = await fetch(`${SIFENDE_BASE_URL}/documento-electronico`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Idempotency-Key': `takeorders-${factura.id}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(sifendePayload),
      });

      const rawText = await sifendeRes.text();
      let resJson: any = {};
      try {
        resJson = rawText ? JSON.parse(rawText) : {};
      } catch {
        resJson = { raw: rawText };
      }

      const { cdc, estadoRaw, qrUrl, kudeUrl, mensaje } =
        extraerDatosRespuestaSifende(resJson);

      const estadoSifen = sifendeRes.ok
        ? normalizarEstadoSifen(estadoRaw, true)
        : 'error';

      const { data: facturaActualizada, error: updFacturaErr } = await adminClient
        .from('facturas')
        .update({
          cdc: cdc || factura.cdc || null,
          estado_sifen: estadoSifen,
          sifen_ambiente: ambienteEmpresa,
          sifen_qr_url: qrUrl || factura.sifen_qr_url || null,
          sifen_kude_url: kudeUrl || factura.sifen_kude_url || null,
          sifen_mensaje:
            mensaje ||
            (sifendeRes.ok
              ? `Enviado a Sifende (${ambienteEmpresa})`
              : `Error HTTP ${sifendeRes.status}`),
          sifen_payload: sifendePayload,
          sifen_respuesta: resJson,
          sifen_emitido_at: new Date().toISOString(),
        })
        .eq('id', factura.id)
        .select('*, sucursales ( nombre )')
        .single();

      if (updFacturaErr) {
        return jsonResponse({ error: updFacturaErr.message }, 400);
      }

      if (!sifendeRes.ok) {
        return jsonResponse(
          {
            error: mensaje || `Sifende devolvió estado ${sifendeRes.status}`,
            factura: facturaActualizada,
          },
          400
        );
      }

      return jsonResponse({ factura: facturaActualizada }, 200);
    }

    // ─── ACCIÓN 3: CONSULTAR ESTADO EN SIFENDE POR CDC ───────────────────────
    if (action === 'consultar') {
      const facturaId = body?.facturaId;
      if (!facturaId) {
        return jsonResponse({ error: 'facturaId es requerido' }, 400);
      }

      const { data: factura } = await adminClient
        .from('facturas')
        .select('*')
        .eq('id', facturaId)
        .maybeSingle();

      if (!factura || factura.empresa_id !== callerPerfil.empresa_id) {
        return jsonResponse({ error: 'Factura no encontrada' }, 404);
      }

      if (!factura.cdc) {
        return jsonResponse(
          { error: 'Esta factura todavía no tiene un CDC generado en SIFEN' },
          400
        );
      }

      const statusRes = await fetch(
        `${SIFENDE_BASE_URL}/documento-electronico/status/${encodeURIComponent(factura.cdc)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            Accept: 'application/json',
          },
        }
      );

      const rawText = await statusRes.text();
      let resJson: any = {};
      try {
        resJson = rawText ? JSON.parse(rawText) : {};
      } catch {
        resJson = { raw: rawText };
      }

      const { estadoRaw, qrUrl, kudeUrl, mensaje } =
        extraerDatosRespuestaSifende(resJson);

      const estadoSifen = statusRes.ok
        ? normalizarEstadoSifen(estadoRaw, true)
        : factura.estado_sifen;

      const { data: facturaActualizada, error: updErr } = await adminClient
        .from('facturas')
        .update({
          estado_sifen: estadoSifen,
          sifen_qr_url: qrUrl || factura.sifen_qr_url,
          sifen_kude_url: kudeUrl || factura.sifen_kude_url,
          sifen_mensaje: mensaje || factura.sifen_mensaje,
          sifen_respuesta: resJson,
        })
        .eq('id', factura.id)
        .select('*, sucursales ( nombre )')
        .single();

      if (updErr) {
        return jsonResponse({ error: updErr.message }, 400);
      }

      return jsonResponse({ factura: facturaActualizada }, 200);
    }

    return jsonResponse({ error: `Acción no soportada: ${action}` }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno en emitir-factura-sifen';
    return jsonResponse({ error: message }, 500);
  }
});
