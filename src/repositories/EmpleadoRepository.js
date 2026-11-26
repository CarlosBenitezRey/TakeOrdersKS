import { supabase } from '../services/supabase';
import { ROLES_CATALOG, resolveRoleId, getRoleCode } from '../config/roles';

/**
 * EmpleadoRepository
 * Único responsable de todas las operaciones de base de datos
 * sobre la tabla `empleados` y consulta del catálogo `roles`.
 */
class EmpleadoRepository {
  _normalizarEmpleado(emp) {
    if (!emp) return emp;
    const rolId = resolveRoleId(emp);
    const rolCodigo = emp.roles?.codigo || emp.rol || getRoleCode(rolId);
    return {
      ...emp,
      rol_id: rolId,
      rol: rolCodigo,
    };
  }

  /**
   * Obtiene el catálogo de roles activos desde `public.roles`,
   * con fallback al catálogo local si falla la consulta.
   */
  async getRoles() {
    const { data, error } = await supabase
      .from('roles')
      .select('id, codigo, nombre, descripcion, activo')
      .neq('activo', false)
      .order('id', { ascending: true });

    if (error || !data || data.length === 0) {
      return ROLES_CATALOG;
    }

    return data.map((r) => ({
      id: Number(r.id),
      codigo: r.codigo,
      label: r.nombre,
      value: r.codigo,
      descripcion: r.descripcion || '',
    }));
  }

  /**
   * Obtiene todos los empleados activos, con datos de su sucursal y su rol.
   * @param {string|null} sucursalId - Filtra por sucursal. Si es null, trae todos.
   * @returns {Array} Lista de empleados activos.
   */
  async getActivos(sucursalId = null) {
    let query = supabase
      .from('empleados')
      .select(`
        *,
        sucursales ( nombre ),
        roles ( id, codigo, nombre )
      `)
      .neq('activo', false)
      .order('nombre', { ascending: true });

    if (sucursalId) {
      query = query.eq('sucursal_id', sucursalId);
    }

    const { data, error } = await query;
    if (error) {
      console.warn('Fallback en getActivos empleados sin join:', error.message);
      let fallback = supabase
        .from('empleados')
        .select('*')
        .neq('activo', false)
        .order('nombre', { ascending: true });

      if (sucursalId) {
        fallback = fallback.eq('sucursal_id', sucursalId);
      }

      const { data: fallbackData, error: fallbackError } = await fallback;
      if (fallbackError) throw fallbackError;
      return (fallbackData || []).map((e) => this._normalizarEmpleado(e));
    }
    return (data || []).map((e) => this._normalizarEmpleado(e));
  }

  /**
   * Obtiene todos los empleados (activos e inactivos), útil para reportes.
   * @returns {Array} Lista completa de empleados.
   */
  async getTodos() {
    const { data, error } = await supabase
      .from('empleados')
      .select(`*, sucursales ( nombre ), roles ( id, codigo, nombre )`)
      .order('nombre', { ascending: true });

    if (error) {
      console.warn('Fallback en getTodos empleados sin join:', error.message);
      const { data: fallbackData, error: fallbackError } = await supabase
        .from('empleados')
        .select('*')
        .order('nombre', { ascending: true });

      if (fallbackError) throw fallbackError;
      return (fallbackData || []).map((e) => this._normalizarEmpleado(e));
    }
    return (data || []).map((e) => this._normalizarEmpleado(e));
  }

  /**
   * Crea un nuevo empleado.
   * @param {object} empleadoData - Datos del empleado a crear.
   * @returns {object} El empleado recién creado.
   */
  async crear(empleadoData) {
    const { data, error } = await supabase
      .from('empleados')
      .insert(empleadoData)
      .select('*, sucursales ( nombre ), roles ( id, codigo, nombre )')
      .single();

    if (error) {
      const { data: plainData, error: plainError } = await supabase
        .from('empleados')
        .insert(empleadoData)
        .select()
        .single();
      if (plainError) throw plainError;
      return this._normalizarEmpleado(plainData);
    }
    return this._normalizarEmpleado(data);
  }

  /**
   * Actualiza los datos de un empleado existente.
   * @param {string} id            - UUID del empleado.
   * @param {object} empleadoData  - Campos a actualizar.
   * @returns {object} El empleado actualizado.
   */
  async actualizar(id, empleadoData) {
    const { data, error } = await supabase
      .from('empleados')
      .update(empleadoData)
      .eq('id', id)
      .select('*, sucursales ( nombre ), roles ( id, codigo, nombre )')
      .single();

    if (error) {
      const { data: plainData, error: plainError } = await supabase
        .from('empleados')
        .update(empleadoData)
        .eq('id', id)
        .select()
        .single();
      if (plainError) throw plainError;
      return this._normalizarEmpleado(plainData);
    }
    return this._normalizarEmpleado(data);
  }

  /**
   * Da de baja lógica a un empleado (activo = false).
   * No elimina el registro para preservar el historial de pagos.
   * @param {string} id - UUID del empleado.
   */
  async darDeBaja(id) {
    const { error } = await supabase
      .from('empleados')
      .update({ activo: false })
      .eq('id', id);

    if (error) throw error;
  }

  /**
   * Reactiva un empleado dado de baja anteriormente.
   * @param {string} id - UUID del empleado.
   */
  async reactivar(id) {
    const { error } = await supabase
      .from('empleados')
      .update({ activo: true })
      .eq('id', id);

    if (error) throw error;
  }
}

// Exportar como Singleton
export default new EmpleadoRepository();
