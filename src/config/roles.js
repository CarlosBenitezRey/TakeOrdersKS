/**
 * Catálogo central de roles del sistema (sincronizado con public.roles en Supabase).
 * Todos los controles de acceso y discriminación de vistas se basan en ROLE_IDS.
 */

export const ROLE_IDS = Object.freeze({
  SUPERADMIN: 1,
  ADMIN: 2,
  CAJERO: 3,
  COCINERO: 4,
  DELIVERY: 5,
  MOZO: 6,
  SUPERVISOR: 7,
});

export const ROLES_CATALOG = [
  {
    id: ROLE_IDS.SUPERADMIN,
    codigo: 'superadmin',
    label: 'SuperAdmin',
    value: 'superadmin',
    descripcion: 'Acceso total al sistema y sucursales',
  },
  {
    id: ROLE_IDS.ADMIN,
    codigo: 'admin',
    label: 'Admin',
    value: 'admin',
    descripcion: 'Gestión administrativa, finanzas, menú y personal',
  },
  {
    id: ROLE_IDS.CAJERO,
    codigo: 'cajero',
    label: 'Cajero',
    value: 'cajero',
    descripcion: 'Toma de pedidos en POS y seguimiento operativo',
  },
  {
    id: ROLE_IDS.COCINERO,
    codigo: 'cocinero',
    label: 'Cocinero',
    value: 'cocinero',
    descripcion: 'Preparación de pedidos en pantalla de Cocina',
  },
  {
    id: ROLE_IDS.DELIVERY,
    codigo: 'delivery',
    label: 'Delivery',
    value: 'delivery',
    descripcion: 'Despacho y entrega de pedidos a domicilio',
  },
  {
    id: ROLE_IDS.MOZO,
    codigo: 'mozo',
    label: 'Mozo',
    value: 'mozo',
    descripcion: 'Atención de salón',
  },
  {
    id: ROLE_IDS.SUPERVISOR,
    codigo: 'supervisor',
    label: 'Supervisor',
    value: 'supervisor',
    descripcion: 'Supervisión operativa de local',
  },
];

const ROLE_BY_ID = ROLES_CATALOG.reduce((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});

/**
 * Convierte un texto/código de rol ('cajero', 'delivery', 'repartidor', 'cocina', etc.)
 * a su ID numérico correspondiente en public.roles.
 * @param {string|null|undefined} rolTexto
 * @param {number} defaultRoleId
 * @returns {number}
 */
export function roleCodeToId(rolTexto, defaultRoleId = ROLE_IDS.CAJERO) {
  if (!rolTexto || typeof rolTexto !== 'string') return defaultRoleId;
  const normalized = rolTexto.toLowerCase().trim();

  if (normalized === 'superadmin') return ROLE_IDS.SUPERADMIN;
  if (normalized === 'admin') return ROLE_IDS.ADMIN;
  if (normalized === 'cajero') return ROLE_IDS.CAJERO;
  if (normalized === 'cocinero' || normalized === 'cocina' || normalized.includes('cocin')) {
    return ROLE_IDS.COCINERO;
  }
  if (
    normalized === 'delivery' ||
    normalized === 'repartidor' ||
    normalized.includes('delivery') ||
    normalized.includes('repartidor')
  ) {
    return ROLE_IDS.DELIVERY;
  }
  if (normalized === 'mozo') return ROLE_IDS.MOZO;
  if (normalized === 'supervisor') return ROLE_IDS.SUPERVISOR;

  return defaultRoleId;
}

/**
 * Resuelve el ID numérico de rol (rol_id) a partir de un objeto de usuario o empleado.
 * Prioriza `entity.rol_id` o `entity.roles?.id`, y usa `entity.rol` como respaldo.
 * @param {object|number|string|null|undefined} entityOrRole
 * @param {number} defaultRoleId
 * @returns {number}
 */
export function resolveRoleId(entityOrRole, defaultRoleId = ROLE_IDS.CAJERO) {
  if (typeof entityOrRole === 'number' && ROLE_BY_ID[entityOrRole]) {
    return entityOrRole;
  }
  if (typeof entityOrRole === 'string') {
    const asNumber = Number(entityOrRole);
    if (Number.isInteger(asNumber) && ROLE_BY_ID[asNumber]) {
      return asNumber;
    }
    return roleCodeToId(entityOrRole, defaultRoleId);
  }
  if (!entityOrRole || typeof entityOrRole !== 'object') {
    return defaultRoleId;
  }

  const directId = Number(entityOrRole.rol_id ?? entityOrRole.rolId ?? entityOrRole.roles?.id);
  if (Number.isInteger(directId) && ROLE_BY_ID[directId]) {
    return directId;
  }

  const roleCode = entityOrRole.roles?.codigo || entityOrRole.rol;
  if (roleCode) {
    return roleCodeToId(roleCode, defaultRoleId);
  }

  return defaultRoleId;
}

/**
 * Obtiene la definición completa del rol a partir de un usuario, empleado, ID o código.
 * @param {object|number|string|null|undefined} entityOrRole
 * @returns {{ id: number, codigo: string, label: string, value: string, descripcion: string }}
 */
export function getRoleMeta(entityOrRole) {
  const roleId = resolveRoleId(entityOrRole);
  return ROLE_BY_ID[roleId] || ROLE_BY_ID[ROLE_IDS.CAJERO];
}

/**
 * Obtiene el código canónico del rol ('superadmin', 'admin', 'cajero', 'cocinero', 'delivery', 'mozo', 'supervisor').
 */
export function getRoleCode(entityOrRole) {
  return getRoleMeta(entityOrRole).codigo;
}

/**
 * Obtiene el nombre legible del rol ('SuperAdmin', 'Admin', 'Cajero', etc.).
 */
export function getRoleLabel(entityOrRole) {
  if (
    entityOrRole &&
    typeof entityOrRole === 'object' &&
    typeof entityOrRole.roles?.nombre === 'string' &&
    entityOrRole.roles.nombre.trim()
  ) {
    return entityOrRole.roles.nombre.trim();
  }
  return getRoleMeta(entityOrRole).label;
}

// ─── Helpers de discriminación de permisos por rol_id ─────────────────────────

export function isSuperAdminRole(entityOrRole) {
  return resolveRoleId(entityOrRole) === ROLE_IDS.SUPERADMIN;
}

export function isAdminOnlyRole(entityOrRole) {
  return resolveRoleId(entityOrRole) === ROLE_IDS.ADMIN;
}

export function hasAdminAccess(entityOrRole) {
  const roleId = resolveRoleId(entityOrRole);
  return roleId === ROLE_IDS.SUPERADMIN || roleId === ROLE_IDS.ADMIN;
}

export function isCajeroRole(entityOrRole) {
  return resolveRoleId(entityOrRole) === ROLE_IDS.CAJERO;
}

export function isCocinaRole(entityOrRole) {
  return resolveRoleId(entityOrRole) === ROLE_IDS.COCINERO;
}

export function isDeliveryRole(entityOrRole) {
  return resolveRoleId(entityOrRole) === ROLE_IDS.DELIVERY;
}
