import { supabase } from './supabase';
import usuarioRepository from '../repositories/UsuarioRepository';
import { resolveRoleId, getRoleCode } from '../config/roles';

/**
 * UsuarioService
 * Gestiona el alta, edición, cambio de rol/contraseña y activación/desactivación
 * de cuentas de acceso para los empleados de la empresa actual.
 */
class UsuarioService {
  async getUsuariosEmpresa() {
    return await usuarioRepository.getUsuariosEmpresa();
  }

  /**
   * Crea una nueva cuenta de acceso (Auth + public.usuarios) vía Edge Function `gestionar-usuario`.
   */
  async crearUsuario({ nombre, email, password, rolId, sucursalId }) {
    if (!nombre?.trim()) {
      throw new Error('El nombre del usuario es obligatorio');
    }
    if (!email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new Error('Ingresá un correo electrónico válido');
    }
    if (!password || password.trim().length < 6) {
      throw new Error('La contraseña inicial debe tener al menos 6 caracteres');
    }

    const resolvedRolId = resolveRoleId(rolId);

    const { data, error } = await supabase.functions.invoke('gestionar-usuario', {
      body: {
        action: 'crear',
        nombre: nombre.trim(),
        email: email.trim().toLowerCase(),
        password: password.trim(),
        rolId: resolvedRolId,
        sucursalId: sucursalId || null,
      },
    });

    if (error) {
      throw new Error(await this._extraerMensajeError(error, data));
    }
    if (data?.error) {
      throw new Error(data.error);
    }

    return data?.usuario;
  }

  /**
   * Actualiza rol, sucursal, nombre, contraseña o estado activo de un usuario existente.
   * Intenta usar la Edge Function `gestionar-usuario` (que también bloquea/cambia clave en Auth)
   * y si no se cambia contraseña hace fallback seguro a `public.usuarios` si la función aún no está desplegada.
   */
  async actualizarUsuario(userId, { nombre, rolId, sucursalId, activo, password }) {
    if (!userId) throw new Error('Usuario inválido');

    const resolvedRolId = rolId !== undefined ? resolveRoleId(rolId) : undefined;
    const tienePassword = typeof password === 'string' && password.trim().length > 0;

    if (tienePassword && password.trim().length < 6) {
      throw new Error('La nueva contraseña debe tener al menos 6 caracteres');
    }

    const { data, error } = await supabase.functions.invoke('gestionar-usuario', {
      body: {
        action: 'actualizar',
        userId,
        nombre: nombre?.trim(),
        rolId: resolvedRolId,
        sucursalId,
        activo,
        password: tienePassword ? password.trim() : undefined,
      },
    });

    if (!error && !data?.error) {
      return data?.usuario;
    }

    // Si el error es de negocio (límite de plan, permisos, etc.), propagarlo directamente
    if (data?.error) {
      throw new Error(data.error);
    }

    // Si requiere cambio de contraseña, la Edge Function es obligatoria
    if (tienePassword) {
      throw new Error(
        'Para cambiar contraseñas debe estar desplegada la Edge Function "gestionar-usuario" en Supabase.'
      );
    }

    // Fallback directo sobre `public.usuarios` (protegido por RLS Admin)
    const campos = {};
    if (nombre?.trim()) campos.nombre = nombre.trim();
    if (resolvedRolId !== undefined) {
      campos.rol_id = resolvedRolId;
      campos.rol = getRoleCode(resolvedRolId);
    }
    if (sucursalId !== undefined) campos.sucursal_id = sucursalId || null;
    if (typeof activo === 'boolean') campos.activo = activo;

    return await usuarioRepository.actualizarCamposPerfil(userId, campos);
  }

  /**
   * Elimina permanentemente un usuario (Auth + public.usuarios) vía Edge Function `gestionar-usuario`.
   */
  async eliminarUsuario(userId) {
    if (!userId) throw new Error('Usuario inválido');

    const { data, error } = await supabase.functions.invoke('gestionar-usuario', {
      body: {
        action: 'eliminar',
        userId,
      },
    });

    if (error) {
      throw new Error(await this._extraerMensajeError(error, data));
    }
    if (data?.error) {
      throw new Error(data.error);
    }

    return data;
  }

  async _extraerMensajeError(error, data) {
    if (data?.error) return data.error;
    try {
      if (error?.context && typeof error.context.json === 'function') {
        const parsed = await error.context.json();
        if (parsed?.error) return parsed.error;
      }
    } catch {
      // ignorar error de parseo
    }
    if (error?.message?.includes('Failed to send a request')) {
      return 'La función "gestionar-usuario" aún no está desplegada en Supabase. Desplegala con Supabase CLI para crear cuentas desde la app.';
    }
    return error?.message || 'No se pudo completar la operación de usuario';
  }
}

export default new UsuarioService();
