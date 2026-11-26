import empleadoRepository from '../repositories/EmpleadoRepository';
import {
  ROLE_IDS,
  ROLES_CATALOG,
  resolveRoleId,
  getRoleCode,
} from '../config/roles';

// Roles disponibles en el sistema (con su ID de tabla public.roles)
export const ROLES_DISPONIBLES = ROLES_CATALOG;

/**
 * EmpleadoService
 * Lógica de negocio para gestión de personal:
 * validaciones, formateo de datos y orquestación del repositorio.
 */
class EmpleadoService {
  /**
   * Obtiene el catálogo de roles desde la tabla `roles`.
   */
  async getRolesDisponibles() {
    return await empleadoRepository.getRoles();
  }

  /**
   * Carga la lista de empleados activos.
   * @param {string|null} sucursalId - Filtrar por sucursal (null = todos).
   * @returns {Array} Lista de empleados activos ordenados por nombre.
   */
  async getEmpleados(sucursalId = null) {
    return await empleadoRepository.getActivos(sucursalId);
  }

  /**
   * Crea un nuevo empleado con validación de datos de entrada.
   * @param {object} formData - Datos del formulario.
   * @throws {Error} Si los campos obligatorios están vacíos.
   * @returns {object} El empleado creado.
   */
  async crearEmpleado(formData) {
    this._validar(formData);

    const empleadoData = this._formatear(formData);
    return await empleadoRepository.crear(empleadoData);
  }

  /**
   * Actualiza los datos de un empleado existente.
   * @param {string} id       - UUID del empleado.
   * @param {object} formData - Datos del formulario.
   * @returns {object} El empleado actualizado.
   */
  async actualizarEmpleado(id, formData) {
    this._validar(formData);

    const empleadoData = this._formatear(formData);
    return await empleadoRepository.actualizar(id, empleadoData);
  }

  /**
   * Da de baja a un empleado (soft delete).
   * @param {string} id - UUID del empleado.
   */
  async darDeBaja(id) {
    if (!id) throw new Error('ID de empleado inválido');
    await empleadoRepository.darDeBaja(id);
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

    return {
      nombre:        nombre.trim(),
      rol_id:        resolvedRolId,
      rol:           resolvedRolCode,
      sucursal_id:   sucursalId || null,
      sueldo_base:   sueldoBase ? parseInt(String(sueldoBase).replace(/\D/g, ''), 10) : 0,
      telefono:      telefono?.trim() || null,
      fecha_ingreso: fechaIngreso || new Date().toISOString().split('T')[0],
      activo:        true,
    };
  }
}

// Exportar como Singleton
export default new EmpleadoService();
