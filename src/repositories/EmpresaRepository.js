import { supabase } from '../services/supabase';

/**
 * EmpresaRepository
 * Operaciones de lectura y actualización sobre `public.empresas` y `public.planes`.
 */
class EmpresaRepository {
  /**
   * Obtiene una empresa por ID junto con su plan SaaS.
   */
  async getById(empresaId) {
    if (!empresaId) return null;

    const { data, error } = await supabase
      .from('empresas')
      .select('*, planes ( * )')
      .eq('id', empresaId)
      .maybeSingle();

    if (!error && data) return data;

    const { data: plainData, error: plainError } = await supabase
      .from('empresas')
      .select('*')
      .eq('id', empresaId)
      .maybeSingle();

    if (plainError) throw plainError;
    return plainData || null;
  }

  /**
   * Actualiza los datos fiscales/comerciales de una empresa (solo Admin/SuperAdmin).
   */
  async actualizar(empresaId, cambios) {
    const { data, error } = await supabase
      .from('empresas')
      .update({
        ...cambios,
        updated_at: new Date().toISOString(),
      })
      .eq('id', empresaId)
      .select('*, planes ( * )')
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Obtiene el catálogo de planes SaaS disponibles.
   */
  async getPlanes() {
    const { data, error } = await supabase
      .from('planes')
      .select('*')
      .neq('activo', false)
      .order('id', { ascending: true });

    if (error) throw error;
    return data || [];
  }
}

export default new EmpresaRepository();
