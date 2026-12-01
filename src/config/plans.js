/**
 * Catálogo de Planes SaaS (sincronizado con public.planes en Supabase).
 * IDs fijos: 1 = Basico | 2 = Intermedio | 3 = Full
 */

export const PLAN_IDS = Object.freeze({
  BASICO: 1,
  INTERMEDIO: 2,
  FULL: 3,
});

export const PLANES_CATALOG = [
  {
    id: PLAN_IDS.BASICO,
    codigo: 'basico',
    nombre: 'Basico',
    precio_mensual_gs: 250000,
    max_sucursales: 1,
    max_usuarios: 3,
    modulo_pos: true,
    modulo_cocina: true,
    modulo_facturacion: true,
    modulo_cms: true,
    modulo_delivery: false,
    modulo_personal: false,
    modulo_pagos: false,
    modulo_balance_avanzado: false,
    modulo_multi_sucursal: false,
  },
  {
    id: PLAN_IDS.INTERMEDIO,
    codigo: 'intermedio',
    nombre: 'Intermedio',
    precio_mensual_gs: 400000,
    max_sucursales: 1,
    max_usuarios: null,
    modulo_pos: true,
    modulo_cocina: true,
    modulo_facturacion: true,
    modulo_cms: true,
    modulo_delivery: true,
    modulo_personal: true,
    modulo_pagos: true,
    modulo_balance_avanzado: true,
    modulo_multi_sucursal: false,
  },
  {
    id: PLAN_IDS.FULL,
    codigo: 'full',
    nombre: 'Full',
    precio_mensual_gs: 550000,
    max_sucursales: 3,
    max_usuarios: null,
    modulo_pos: true,
    modulo_cocina: true,
    modulo_facturacion: true,
    modulo_cms: true,
    modulo_delivery: true,
    modulo_personal: true,
    modulo_pagos: true,
    modulo_balance_avanzado: true,
    modulo_multi_sucursal: true,
  },
];

const PLAN_BY_ID = PLANES_CATALOG.reduce((acc, plan) => {
  acc[plan.id] = plan;
  return acc;
}, {});

/**
 * Resuelve el objeto de plan efectivo de un usuario/empresa.
 * Si no se encuentra plan (ej. fallback), asume Full para no bloquear la operación.
 */
export function resolvePlan(userOrEmpresa) {
  if (!userOrEmpresa || typeof userOrEmpresa !== 'object') {
    return PLAN_BY_ID[PLAN_IDS.FULL];
  }

  const empresa = userOrEmpresa.empresa || userOrEmpresa.empresas || userOrEmpresa;
  const planFromDb = empresa?.planes || empresa?.plan || userOrEmpresa.plan;

  if (planFromDb && typeof planFromDb === 'object' && planFromDb.id) {
    const base = PLAN_BY_ID[Number(planFromDb.id)] || PLAN_BY_ID[PLAN_IDS.FULL];
    return { ...base, ...planFromDb, id: Number(planFromDb.id) };
  }

  const directPlanId = Number(empresa?.plan_id ?? userOrEmpresa?.plan_id);
  if (Number.isInteger(directPlanId) && PLAN_BY_ID[directPlanId]) {
    return PLAN_BY_ID[directPlanId];
  }

  return PLAN_BY_ID[PLAN_IDS.FULL];
}

/**
 * Verifica si un módulo específico está habilitado para el plan del usuario/empresa.
 * @param {object} userOrEmpresa
 * @param {'pos'|'cocina'|'facturacion'|'cms'|'delivery'|'personal'|'pagos'|'balance_avanzado'|'multi_sucursal'} modulo
 * @returns {boolean}
 */
export function hasPlanModule(userOrEmpresa, modulo) {
  const plan = resolvePlan(userOrEmpresa);
  const key = `modulo_${modulo}`;
  if (typeof plan[key] === 'boolean') {
    return plan[key];
  }
  return true;
}

/**
 * Verifica si la suscripción de la empresa está activa (trial o activo y no vencida).
 */
export function isSubscriptionActive(userOrEmpresa) {
  const empresa = userOrEmpresa?.empresa || userOrEmpresa?.empresas;
  if (!empresa) return true;

  if (empresa.activo === false) return false;

  const estado = (empresa.estado_suscripcion || 'activo').toLowerCase().trim();
  if (estado !== 'activo' && estado !== 'trial') {
    return false;
  }

  if (empresa.fecha_vencimiento) {
    const todayStr = new Date().toISOString().split('T')[0];
    if (String(empresa.fecha_vencimiento) < todayStr) {
      return false;
    }
  }

  return true;
}

/**
 * Extrae los datos fiscales normalizados para tickets y facturas legales.
 */
export function getEmpresaFiscalData(userOrEmpresa, fallbackData) {
  const empresa = userOrEmpresa?.empresa || userOrEmpresa?.empresas || userOrEmpresa;
  if (!empresa || (!empresa.nombre_fantasia && !empresa.razon_social && !empresa.ruc)) {
    return fallbackData;
  }

  return {
    nombreFantasia: empresa.nombre_fantasia || fallbackData.nombreFantasia,
    razonSocial: empresa.razon_social || fallbackData.razonSocial,
    ruc: empresa.ruc || fallbackData.ruc,
    actividad: empresa.actividad || fallbackData.actividad,
    direccion: empresa.direccion || fallbackData.direccion,
    telefono: empresa.telefono || fallbackData.telefono,
    timbrado: empresa.timbrado || fallbackData.timbrado,
    vigencia: empresa.vigencia_timbrado || fallbackData.vigencia,
  };
}
