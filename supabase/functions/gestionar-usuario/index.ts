// Supabase Edge Function: gestionar-usuario
// Permite a un Admin o SuperAdmin (rol_id 1 o 2) crear usuarios en auth.users + public.usuarios
// o cambiar contraseña / estado de usuarios de SU propia empresa, respetando planes.max_usuarios.
//
// Despliegue con Supabase CLI:
//   supabase functions deploy gestionar-usuario
// (Las variables SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY
//  son inyectadas automáticamente por Supabase.)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ROLE_CODES: Record<number, string> = {
  1: 'superadmin',
  2: 'admin',
  3: 'cajero',
  4: 'cocinero',
  5: 'delivery',
  6: 'mozo',
  7: 'supervisor',
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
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

    // 1. Verificar identidad del usuario que llama usando su JWT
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

    // 2. Cliente administrativo (service_role) para validar empresa/plan y operar auth.admin
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Buscar perfil del llamante por id o email
    let { data: callerPerfil } = await adminClient
      .from('usuarios')
      .select('id, rol_id, empresa_id, activo, empresas ( id, plan_id, planes ( id, nombre, max_usuarios ) )')
      .eq('id', callerAuth.id)
      .maybeSingle();

    if (!callerPerfil && callerAuth.email) {
      const { data: byEmail } = await adminClient
        .from('usuarios')
        .select('id, rol_id, empresa_id, activo, empresas ( id, plan_id, planes ( id, nombre, max_usuarios ) )')
        .ilike('email', callerAuth.email)
        .maybeSingle();
      callerPerfil = byEmail;
    }

    if (!callerPerfil) {
      return jsonResponse({ error: 'No se encontró tu perfil de usuario' }, 403);
    }

    if (![1, 2].includes(Number(callerPerfil.rol_id))) {
      return jsonResponse(
        { error: 'Solo los administradores pueden gestionar cuentas de acceso' },
        403
      );
    }

    if (!callerPerfil.empresa_id) {
      return jsonResponse({ error: 'Tu usuario no tiene una empresa asignada' }, 400);
    }

    const body = await req.json();
    const action = body?.action || 'crear';

    // ─── ACCIÓN 1: CREAR NUEVO USUARIO ───────────────────────────────────────
    if (action === 'crear') {
      const nombre = String(body?.nombre || '').trim();
      const email = String(body?.email || '').trim().toLowerCase();
      const password = String(body?.password || '');
      const rolId = Number(body?.rolId || 3);
      const sucursalId = body?.sucursalId || null;

      if (!nombre) return jsonResponse({ error: 'El nombre es obligatorio' }, 400);
      if (!email || !email.includes('@')) {
        return jsonResponse({ error: 'Ingresá un correo electrónico válido' }, 400);
      }
      if (password.length < 6) {
        return jsonResponse(
          { error: 'La contraseña debe tener al menos 6 caracteres' },
          400
        );
      }
      if (!ROLE_CODES[rolId]) {
        return jsonResponse({ error: 'Rol inválido' }, 400);
      }
      // Un Admin (2) no puede crear un SuperAdmin (1)
      if (Number(callerPerfil.rol_id) !== 1 && rolId === 1) {
        return jsonResponse(
          { error: 'No tenés permisos para asignar el rol SuperAdmin' },
          403
        );
      }

      // Validar límite de usuarios activos según el plan de la empresa
      const empresaInfo = callerPerfil.empresas as {
        planes?: { nombre?: string; max_usuarios?: number | null };
      } | null;
      const maxUsuarios = empresaInfo?.planes?.max_usuarios ?? null;
      const planNombre = empresaInfo?.planes?.nombre || 'actual';

      if (maxUsuarios !== null) {
        const { count } = await adminClient
          .from('usuarios')
          .select('id', { count: 'exact', head: true })
          .eq('empresa_id', callerPerfil.empresa_id)
          .neq('activo', false);

        if ((count ?? 0) >= maxUsuarios) {
          return jsonResponse(
            {
              error: `Límite alcanzado: tu Plan ${planNombre} permite hasta ${maxUsuarios} usuarios activos. Actualizá tu plan para agregar más cuentas.`,
            },
            403
          );
        }
      }

      // Crear usuario en Supabase Auth (confirmado inmediatamente)
      const { data: createdAuth, error: createAuthError } =
        await adminClient.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            nombre,
            rol_id: rolId,
            rol: ROLE_CODES[rolId],
            empresa_id: callerPerfil.empresa_id,
          },
        });

      if (createAuthError || !createdAuth?.user) {
        const msg = createAuthError?.message?.includes('already been registered')
          ? 'Ya existe una cuenta registrada con ese correo electrónico'
          : createAuthError?.message || 'No se pudo crear el usuario en Auth';
        return jsonResponse({ error: msg }, 400);
      }

      // Insertar registro espejo en public.usuarios con el empresa_id del Admin
      const { data: insertedPerfil, error: insertError } = await adminClient
        .from('usuarios')
        .insert({
          id: createdAuth.user.id,
          nombre,
          email,
          rol_id: rolId,
          rol: ROLE_CODES[rolId],
          sucursal_id: sucursalId,
          empresa_id: callerPerfil.empresa_id,
          activo: true,
        })
        .select('*, roles ( id, codigo, nombre ), sucursales ( id, nombre )')
        .single();

      if (insertError) {
        // Revertir usuario en Auth si falló la inserción en public.usuarios
        await adminClient.auth.admin.deleteUser(createdAuth.user.id);
        return jsonResponse(
          { error: `Error al guardar perfil de usuario: ${insertError.message}` },
          400
        );
      }

      return jsonResponse({ usuario: insertedPerfil }, 201);
    }

    // ─── ACCIÓN 2: ACTUALIZAR USUARIO (ROL, SUCURSAL, ESTADO, CONTRASEÑA) ────
    if (action === 'actualizar') {
      const targetUserId = String(body?.userId || '').trim();
      if (!targetUserId) {
        return jsonResponse({ error: 'ID de usuario requerido' }, 400);
      }

      // Verificar que el usuario objetivo pertenece a la misma empresa
      const { data: targetUser } = await adminClient
        .from('usuarios')
        .select('id, empresa_id, rol_id, activo')
        .eq('id', targetUserId)
        .maybeSingle();

      if (!targetUser || targetUser.empresa_id !== callerPerfil.empresa_id) {
        return jsonResponse({ error: 'Usuario no encontrado en tu empresa' }, 404);
      }

      if (targetUserId === callerPerfil.id && body?.activo === false) {
        return jsonResponse(
          { error: 'No podés desactivar tu propia cuenta de administrador' },
          400
        );
      }

      // Si se está reactivando un usuario, volver a comprobar el límite del plan
      if (body?.activo === true && targetUser.activo === false) {
        const empresaInfo = callerPerfil.empresas as {
          planes?: { nombre?: string; max_usuarios?: number | null };
        } | null;
        const maxUsuarios = empresaInfo?.planes?.max_usuarios ?? null;
        if (maxUsuarios !== null) {
          const { count } = await adminClient
            .from('usuarios')
            .select('id', { count: 'exact', head: true })
            .eq('empresa_id', callerPerfil.empresa_id)
            .neq('activo', false);

          if ((count ?? 0) >= maxUsuarios) {
            return jsonResponse(
              {
                error: `No se puede reactivar: tu plan permite hasta ${maxUsuarios} usuarios activos.`,
              },
              403
            );
          }
        }
      }

      const updates: Record<string, unknown> = {};
      if (typeof body?.nombre === 'string' && body.nombre.trim()) {
        updates.nombre = body.nombre.trim();
      }
      if (body?.rolId !== undefined) {
        const newRolId = Number(body.rolId);
        if (!ROLE_CODES[newRolId]) {
          return jsonResponse({ error: 'Rol inválido' }, 400);
        }
        if (Number(callerPerfil.rol_id) !== 1 && newRolId === 1) {
          return jsonResponse(
            { error: 'No tenés permisos para asignar SuperAdmin' },
            403
          );
        }
        updates.rol_id = newRolId;
        updates.rol = ROLE_CODES[newRolId];
      }
      if (body?.sucursalId !== undefined) {
        updates.sucursal_id = body.sucursalId || null;
      }
      if (typeof body?.activo === 'boolean') {
        updates.activo = body.activo;
      }

      // Si se envió nueva contraseña o cambio de estado activo, reflejar en Auth
      const authUpdates: Record<string, unknown> = {};
      if (typeof body?.password === 'string' && body.password.trim()) {
        if (body.password.trim().length < 6) {
          return jsonResponse(
            { error: 'La nueva contraseña debe tener al menos 6 caracteres' },
            400
          );
        }
        authUpdates.password = body.password.trim();
      }
      if (typeof body?.activo === 'boolean') {
        // Bloquear/desbloquear login a nivel de Supabase Auth también
        authUpdates.ban_duration = body.activo ? 'none' : '876000h';
      }

      if (Object.keys(authUpdates).length > 0) {
        const { error: authUpdateErr } = await adminClient.auth.admin.updateUserById(
          targetUserId,
          authUpdates
        );
        if (authUpdateErr) {
          return jsonResponse(
            { error: `Error actualizando credenciales: ${authUpdateErr.message}` },
            400
          );
        }
      }

      const { data: updatedPerfil, error: updateError } = await adminClient
        .from('usuarios')
        .update(updates)
        .eq('id', targetUserId)
        .select('*, roles ( id, codigo, nombre ), sucursales ( id, nombre )')
        .single();

      if (updateError) {
        return jsonResponse({ error: updateError.message }, 400);
      }

      return jsonResponse({ usuario: updatedPerfil }, 200);
    }

    // ─── ACCIÓN 3: ELIMINAR USUARIO PERMANENTEMENTE ──────────────────────────
    if (action === 'eliminar') {
      const targetUserId = String(body?.userId || '').trim();
      if (!targetUserId) {
        return jsonResponse({ error: 'ID de usuario requerido' }, 400);
      }

      if (targetUserId === callerPerfil.id) {
        return jsonResponse(
          { error: 'No podés eliminar tu propia cuenta de administrador' },
          400
        );
      }

      // Verificar que el usuario objetivo pertenece a la misma empresa
      const { data: targetUser } = await adminClient
        .from('usuarios')
        .select('id, empresa_id, rol_id')
        .eq('id', targetUserId)
        .maybeSingle();

      if (!targetUser || targetUser.empresa_id !== callerPerfil.empresa_id) {
        return jsonResponse({ error: 'Usuario no encontrado en tu empresa' }, 404);
      }

      if (Number(callerPerfil.rol_id) !== 1 && Number(targetUser.rol_id) === 1) {
        return jsonResponse(
          { error: 'No tenés permisos para eliminar un SuperAdmin' },
          403
        );
      }

      // Desvincular usuario_id en pedidos/facturas históricos si existen FK sin ON DELETE SET NULL
      await adminClient
        .from('pedidos')
        .update({ usuario_id: null })
        .eq('usuario_id', targetUserId);

      await adminClient
        .from('facturas')
        .update({ usuario_id: null })
        .eq('usuario_id', targetUserId);

      // Eliminar registro de public.usuarios
      const { error: deleteProfileError } = await adminClient
        .from('usuarios')
        .delete()
        .eq('id', targetUserId);

      if (deleteProfileError) {
        return jsonResponse(
          { error: `No se pudo eliminar el perfil: ${deleteProfileError.message}` },
          400
        );
      }

      // Eliminar cuenta de Supabase Auth
      const { error: deleteAuthError } =
        await adminClient.auth.admin.deleteUser(targetUserId);

      if (deleteAuthError && !deleteAuthError.message?.toLowerCase().includes('not found')) {
        return jsonResponse(
          { error: `Perfil eliminado, pero falló Auth: ${deleteAuthError.message}` },
          400
        );
      }

      return jsonResponse({ deleted: true, userId: targetUserId }, 200);
    }

    return jsonResponse({ error: `Acción no soportada: ${action}` }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno en gestionar-usuario';
    return jsonResponse({ error: message }, 500);
  }
});
