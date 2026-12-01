import { supabase } from './supabase';
import empresaRepository from '../repositories/EmpresaRepository';

/**
 * EmpresaService
 * Gestiona los datos fiscales de la empresa (Multi-Tenant) y su configuración
 * de Facturación Electrónica SIFEN (Sifende).
 */
class EmpresaService {
  async getEmpresaActual(empresaId) {
    return await empresaRepository.getById(empresaId);
  }

  /**
   * Actualiza los datos fiscales de la empresa y/o sus credenciales SIFEN.
   * Las API Keys de Sifende (`sk_sandbox_`, `sk_test_`, `sk_live_`) se envían
   * a la Edge Function para almacenarse en tabla privada protegida por RLS.
   */
  async actualizarConfiguracion(empresaId, formData) {
    if (!formData?.nombreFantasia?.trim()) {
      throw new Error('El nombre de fantasía del local es obligatorio');
    }
    if (!formData?.razonSocial?.trim()) {
      throw new Error('La razón social es obligatoria');
    }
    if (!formData?.ruc?.trim()) {
      throw new Error('El RUC de la empresa es obligatorio');
    }

    const payloadEdge = {
      action: 'configurar',
      nombreFantasia: formData.nombreFantasia.trim(),
      razonSocial: formData.razonSocial.trim(),
      ruc: formData.ruc.trim(),
      actividad: formData.actividad?.trim() || 'Venta de Comidas Rápidas y Bebidas',
      direccion: formData.direccion?.trim() || '',
      telefono: formData.telefono?.trim() || '',
      timbrado: formData.timbrado?.trim() || '',
      vigenciaTimbrado: formData.vigenciaTimbrado?.trim() || '',
      sifenHabilitado: Boolean(formData.sifenHabilitado),
      sifenAmbiente: formData.sifenAmbiente || 'sandbox',
      sifenEstablecimiento: Number(formData.sifenEstablecimiento || 1),
      sifenPuntoExpedicion: Number(formData.sifenPuntoExpedicion || 1),
      sifenApiKey: formData.sifenApiKey?.trim() || undefined,
    };

    const { data, error } = await supabase.functions.invoke('emitir-factura-sifen', {
      body: payloadEdge,
    });

    if (!error && !data?.error && data?.empresa) {
      return data.empresa;
    }

    if (data?.error) {
      throw new Error(data.error);
    }

    if (formData.sifenApiKey?.trim()) {
      throw new Error(
        'Para guardar la API Key de Sifende de forma segura debe estar desplegada la Edge Function "emitir-factura-sifen".'
      );
    }

    // Fallback para actualizar solo datos públicos/fiscales si la Edge Function aún no está desplegada
    return await empresaRepository.actualizar(empresaId, {
      nombre_fantasia: payloadEdge.nombreFantasia,
      razon_social: payloadEdge.razonSocial,
      ruc: payloadEdge.ruc,
      actividad: payloadEdge.actividad,
      direccion: payloadEdge.direccion,
      telefono: payloadEdge.telefono,
      timbrado: payloadEdge.timbrado,
      vigencia_timbrado: payloadEdge.vigenciaTimbrado,
      sifen_habilitado: payloadEdge.sifenHabilitado,
      sifen_ambiente: payloadEdge.sifenAmbiente,
      sifen_establecimiento: payloadEdge.sifenEstablecimiento,
      sifen_punto_expedicion: payloadEdge.sifenPuntoExpedicion,
    });
  }
}

export default new EmpresaService();
