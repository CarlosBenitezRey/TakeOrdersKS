import empleadoRepository from '../repositories/EmpleadoRepository';
import usuarioService from './UsuarioService';
import {
  ROLE_IDS,
  ROLES_CATALOG,
  resolveRoleId,
  getRoleCode,
} from '../config/roles';
import { parseDDMMYYYYToISO } from '../utils/dateFormat';

// Roles disponibles en el sistema (con su ID de tabla public.roles)
export const ROLES_DISPONIBLES = ROLES_CATALOG;

// Roles que habitualmente necesitan iniciar sesión en el sistema
export const ROLES_CON_ACCESO_DEFAULT = [
  ROLE_IDS.ADMIN,
  ROLE_IDS.CAJERO,
  ROLE_IDS.COCINERO,
  ROLE_IDS.DELIVERY,
];

/**
 * EmpleadoService
 * Lógica de negocio unificada para gestión de personal y sus cuentas de acceso:
 * validaciones, formateo de datos, sincronización con `usuarios` y orquestación.
 */
class EmpleadoService {
  /**
   * Obtiene el catálogo de roles desde la tabla `roles`.
   */
  async getRolesDisponibles() {
    return await empleadoRepository.getRoles();
  }

  /**
   * Carga la lista de empleados activos (con su cuenta de acceso vinculada si existe).
   * @param {string|null} sucursalId - Filtrar por sucursal (null = todos).
   * @returns {Array} Lista de empleados activos ordenados por nombre.
   */
  async getEmpleados(sucursalId = null) {
    return await empleadoRepository.getActivos(sucursalId);
  }

  /**
   * Crea un nuevo empleado y, si `formData.tieneAcceso` está activo,
   * crea y vincula su cuenta de usuario en Auth + `public.usuarios`.
   */
  async crearEmpleado(formData) {
    this._validar(formData);

    const empleadoData = this._formatear(formData);
    let usuarioCreado = null;

    if (formData.tieneAcceso) {
      usuarioCreado = await usuarioService.crearUsuario({
        nombre: empleadoData.nombre,
        email: formData.email,
        password: formData.password,
        rolId: empleadoData.rol_id,
        sucursalId: empleadoData.sucursal_id,
      });

      if (usuarioCreado?.id) {
        empleadoData.usuario_id = usuarioCreado.id;
      }
    }

    try {
      return await empleadoRepository.crear(empleadoData);
    } catch (error) {
      // Si se creó el usuario pero falló insertar el empleado, intentar limpiar para no dejar huérfanos
      if (usuarioCreado?.id) {
        try {
          await usuarioService.eliminarUsuario(usuarioCreado.id);
        } catch {
          // ignorar fallo de rollback
        }
      }
      throw error;
    }
  }

  /**
   * Actualiza un empleado existente y sincroniza su cuenta de acceso:
   * - Si ya tiene usuario vinculado: sincroniza nombre/rol/sucursal, activa/pausa acceso y opcionalmente cambia contraseña.
   * - Si no tiene usuario y se activa `tieneAcceso`: crea la cuenta y la vincula.
   */
  async actualizarEmpleado(id, formData, empleadoActual = null) {
    this._validar(formData);

    const empleadoData = this._formatear(formData);
    const usuarioIdExistente =
      empleadoActual?.usuario_id || empleadoActual?.usuario?.id || null;

    if (usuarioIdExistente) {
      await usuarioService.actualizarUsuario(usuarioIdExistente, {
        nombre: empleadoData.nombre,
        rolId: empleadoData.rol_id,
        sucursalId: empleadoData.sucursal_id,
        activo: Boolean(formData.tieneAcceso),
        password: formData.password?.trim() ? formData.password.trim() : undefined,
      });
    } else if (formData.tieneAcceso) {
      const usuarioCreado = await usuarioService.crearUsuario({
        nombre: empleadoData.nombre,
        email: formData.email,
        password: formData.password,
        rolId: empleadoData.rol_id,
        sucursalId: empleadoData.sucursal_id,
      });
      if (usuarioCreado?.id) {
        empleadoData.usuario_id = usuarioCreado.id;
      }
    }

    return await empleadoRepository.actualizar(id, empleadoData);
  }

  /**
   * Da de baja a un empleado (soft delete) y, si tiene usuario vinculado,
   * revoca automáticamente su acceso al sistema (`activo = false`).
   * @param {string|object} empleadoOrId - Objeto empleado o UUID.
   */
  async darDeBaja(empleadoOrId) {
    const id = typeof empleadoOrId === 'object' ? empleadoOrId?.id : empleadoOrId;
    const usuarioId =
      typeof empleadoOrId === 'object'
        ? empleadoOrId?.usuario_id || empleadoOrId?.usuario?.id || null
        : null;

    if (!id) throw new Error('ID de empleado inválido');

    await empleadoRepository.darDeBaja(id);

    if (usuarioId) {
      try {
        await usuarioService.actualizarUsuario(usuarioId, { activo: false });
      } catch (err) {
        console.warn('No se pudo desactivar el usuario vinculado al dar de baja:', err?.message);
      }
    }
  }

  // ─── Métodos privados ───────────────────────────────────────────────────────

  /**
   * Valida que los campos obligatorios estén presentes.
   * @param {object} formData
   * @throws {Error} Si falta el nombre o el rol.
   */
  _validar({ nombre, rolId, rol }) {
    if (!nombre?.trim()) {
      throw new Error('El nombre del empleado es obligatorio');
    }
    if (!rolId && !rol?.trim()) {
      throw new Error('Debe seleccionar un rol para el empleado');
    }
  }

  /**
   * Construye el objeto limpio para insertar/actualizar en la BD.
   * Guarda tanto `rol_id` (FK a public.roles) como `rol` (código texto por compatibilidad).
   * @param {object} formData
   * @returns {object}
   */
  _formatear({ nombre, rolId, rol, sucursalId, sueldoBase, telefono, fechaIngreso }) {
    const resolvedRolId = resolveRoleId(
      { rol_id: rolId, rol },
      ROLE_IDS.CAJERO
    );
    const resolvedRolCode = getRoleCode(resolvedRolId);

    let fechaIngresoISO = new Date().toISOString().split('T')[0];
    if (fechaIngreso && String(fechaIngreso).trim()) {
      const parsed = parseDDMMYYYYToISO(fechaIngreso);
      if (!parsed) {
        throw new Error('Ingresá la fecha de ingreso en formato dd/mm/aaaa');
      }
      fechaIngresoISO = parsed;
    }

    return {
      nombre:        nombre.trim(),
      rol_id:        resolvedRolId,
      rol:           resolvedRolCode,
      sucursal_id:   sucursalId || null,
      sueldo_base:   sueldoBase ? parseInt(String(sueldoBase).replace(/\D/g, ''), 10) : 0,
      telefono:      telefono?.trim() || null,
      fecha_ingreso: fechaIngresoISO,
      activo:        true,
    };
  }
}

// Exportar como Singleton
export default new EmpleadoService();
