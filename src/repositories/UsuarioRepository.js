import { supabase } from '../services/supabase';
import { resolveRoleId, getRoleCode } from '../config/roles';

/**
 * UsuarioRepository
 * Único responsable de todas las operaciones de base de datos
 * sobre la tabla `usuarios` y su relación con `roles`.
 */
class UsuarioRepository {
  /**
   * Normaliza el registro de usuario asegurando que siempre tenga `rol_id` y `rol` sincronizados.
   */
  _normalizarPerfil(record) {
    if (!record) return null;
    const rolId = resolveRoleId(record);
    const rolCodigo = record.roles?.codigo || record.rol || getRoleCode(rolId);
    return {
      ...record,
      rol_id: rolId,
      rol: rolCodigo,
    };
  }

  /**
   * Busca el perfil de un usuario por su ID de Auth (o por email como respaldo).
   * Incluye el join con la tabla `roles`.
   * @param {string} userId - UUID del usuario autenticado.
   * @param {string|null} userEmail - Email opcional de respaldo.
   * @returns {object|null} El perfil del usuario normalizado, o null si no existe.
   */
  async getPerfilById(userId, userEmail = null) {
    const { data, error } = await supabase
      .from('usuarios')
      .select('*, roles ( id, codigo, nombre )')
      .eq('id', userId)
      .maybeSingle();

    if (!error && data) {
      return this._normalizarPerfil(data);
    }

    // Fallback sin join por si la relación FK aún no está en caché de PostgREST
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
        .select('*, roles ( id, codigo, nombre )')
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
