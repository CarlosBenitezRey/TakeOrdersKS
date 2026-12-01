import { supabase } from '../services/supabase';
import { resolveRoleId, getRoleCode } from '../config/roles';
import { resolvePlan } from '../config/plans';

const SELECT_PERFIL_CON_RELACIONES = `
  *,
  roles ( id, codigo, nombre ),
  empresas (
    *,
    planes ( * )
  )
`;

/**
 * UsuarioRepository
 * Único responsable de todas las operaciones de base de datos
 * sobre la tabla `usuarios` y sus relaciones con `roles` y `empresas`.
 */
class UsuarioRepository {
  /**
   * Normaliza el registro de usuario asegurando que siempre tenga `rol_id`, `rol`,
   * `empresa` y `plan` listos para el frontend SaaS.
   */
  _normalizarPerfil(record) {
    if (!record) return null;
    const rolId = resolveRoleId(record);
    const rolCodigo = record.roles?.codigo || record.rol || getRoleCode(rolId);
    const empresa = record.empresas || record.empresa || null;
    const plan = resolvePlan({ empresa, plan_id: empresa?.plan_id });

    return {
      ...record,
      rol_id: rolId,
      rol: rolCodigo,
      empresa,
      plan,
    };
  }

  /**
   * Busca el perfil de un usuario por su ID de Auth (o por email como respaldo).
   * Incluye los joins con `roles` y `empresas -> planes`.
   * @param {string} userId - UUID del usuario autenticado.
   * @param {string|null} userEmail - Email opcional de respaldo.
   * @returns {object|null} El perfil del usuario normalizado, o null si no existe.
   */
  async getPerfilById(userId, userEmail = null) {
    const { data, error } = await supabase
      .from('usuarios')
      .select(SELECT_PERFIL_CON_RELACIONES)
      .eq('id', userId)
      .maybeSingle();

    if (!error && data) {
      return this._normalizarPerfil(data);
    }

    // Fallback sin join completo por si alguna relación FK aún no está en caché de PostgREST
    if (error) {
      const { data: plainData } = await supabase
        .from('usuarios')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (plainData) {
        return this._normalizarPerfil(plainData);
      }
    }

    if (userEmail && typeof userEmail === 'string' && userEmail.trim()) {
      const { data: dataByEmail, error: emailError } = await supabase
        .from('usuarios')
        .select(SELECT_PERFIL_CON_RELACIONES)
        .ilike('email', userEmail.trim())
        .maybeSingle();

      if (!emailError && dataByEmail) {
        return this._normalizarPerfil(dataByEmail);
      }

      const { data: plainByEmail } = await supabase
        .from('usuarios')
        .select('*')
        .ilike('email', userEmail.trim())
        .maybeSingle();

      if (plainByEmail) {
        return this._normalizarPerfil(plainByEmail);
      }
    }

    if (error) throw error;
    return null;
  }

  /**
   * Lista todos los usuarios de la empresa actual (RLS filtra por empresa_id).
   */
  async getUsuariosEmpresa() {
    const { data, error } = await supabase
      .from('usuarios')
      .select('*, roles ( id, codigo, nombre ), sucursales ( id, nombre )')
      .order('nombre', { ascending: true });

    if (error) {
      const { data: plainData, error: plainError } = await supabase
        .from('usuarios')
        .select('*')
        .order('nombre', { ascending: true });
      if (plainError) throw plainError;
      return (plainData || []).map((u) => this._normalizarPerfil(u));
    }

    return (data || []).map((u) => this._normalizarPerfil(u));
  }

  /**
   * Actualiza directamente nombre, rol_id, sucursal_id o activo en `public.usuarios`
   * (usado como respaldo si no hay cambio de contraseña ni Edge Function desplegada).
   */
  async actualizarCamposPerfil(userId, campos) {
    const { data, error } = await supabase
      .from('usuarios')
      .update(campos)
      .eq('id', userId)
      .select('*, roles ( id, codigo, nombre ), sucursales ( id, nombre )')
      .single();

    if (error) throw error;
    return this._normalizarPerfil(data);
  }

  /**
   * Verifica si un usuario existe en la tabla `usuarios`.
   * Usado para validar la FK antes de crear un pedido.
   * @param {string} userId - UUID del usuario a verificar.
   * @returns {boolean} True si el usuario existe en la tabla.
   */
  async existeEnTabla(userId) {
    const { data } = await supabase
      .from('usuarios')
      .select('id')
      .eq('id', userId)
      .single();

    return !!data;
  }
}

// Exportar como Singleton
export default new UsuarioRepository();
