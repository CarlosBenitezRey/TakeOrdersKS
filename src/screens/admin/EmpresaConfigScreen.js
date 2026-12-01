import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  SafeAreaView,
  Platform,
  StatusBar,
  ScrollView,
  KeyboardAvoidingView,
  Switch,
} from 'react-native';
import empresaService from '../../services/EmpresaService';
import { DATOS_EMPRESA } from '../../services/FacturaService';
import { PRODUCT_CONFIG } from '../../config/productConfig';
import { POS_COLORS, SPACING, BORDER_RADIUS, TYPOGRAPHY } from '../../theme/theme';

const AMBIENTES_SIFEN = [
  { id: 'sandbox', label: 'Sandbox (Pruebas internas)' },
  { id: 'test', label: 'Homologación (SIFEN Test)' },
  { id: 'prod', label: 'Producción (DNIT Live)' },
];

export default function EmpresaConfigScreen({
  userProfile,
  onClose,
  onEmpresaUpdated,
}) {
  const empresaInicial = userProfile?.empresa || {};

  const [formData, setFormData] = useState({
    nombreFantasia: empresaInicial.nombre_fantasia || DATOS_EMPRESA.nombreFantasia,
    razonSocial: empresaInicial.razon_social || DATOS_EMPRESA.razonSocial,
    ruc: empresaInicial.ruc || DATOS_EMPRESA.ruc,
    actividad: empresaInicial.actividad || DATOS_EMPRESA.actividad,
    direccion: empresaInicial.direccion || DATOS_EMPRESA.direccion,
    telefono: empresaInicial.telefono || DATOS_EMPRESA.telefono,
    timbrado: empresaInicial.timbrado || DATOS_EMPRESA.timbrado,
    vigenciaTimbrado: empresaInicial.vigencia_timbrado || DATOS_EMPRESA.vigencia,
    sifenHabilitado: Boolean(empresaInicial.sifen_habilitado),
    sifenAmbiente: empresaInicial.sifen_ambiente || 'sandbox',
    sifenEstablecimiento: String(empresaInicial.sifen_establecimiento || 1),
    sifenPuntoExpedicion: String(empresaInicial.sifen_punto_expedicion || 1),
    sifenApiKey: '',
  });

  const [apiKeyConfigurada, setApiKeyConfigurada] = useState(
    Boolean(empresaInicial.sifen_api_key_configurada)
  );
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState({ text: '', type: '' });

  useEffect(() => {
    if (userProfile?.empresa_id) {
      empresaService
        .getEmpresaActual(userProfile.empresa_id)
        .then((emp) => {
          if (!emp) return;
          setApiKeyConfigurada(Boolean(emp.sifen_api_key_configurada));
          setFormData((prev) => ({
            ...prev,
            nombreFantasia: emp.nombre_fantasia || prev.nombreFantasia,
            razonSocial: emp.razon_social || prev.razonSocial,
            ruc: emp.ruc || prev.ruc,
            actividad: emp.actividad || prev.actividad,
            direccion: emp.direccion || '',
            telefono: emp.telefono || '',
            timbrado: emp.timbrado || '',
            vigenciaTimbrado: emp.vigencia_timbrado || '',
            sifenHabilitado: Boolean(emp.sifen_habilitado),
            sifenAmbiente: emp.sifen_ambiente || 'sandbox',
            sifenEstablecimiento: String(emp.sifen_establecimiento || 1),
            sifenPuntoExpedicion: String(emp.sifen_punto_expedicion || 1),
          }));
        })
        .catch(() => {});
    }
  }, [userProfile?.empresa_id]);

  const showStatus = (text, type = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage({ text: '', type: '' }), 4500);
  };

  const handleGuardar = async () => {
    try {
      setSaving(true);
      const empresaActualizada = await empresaService.actualizarConfiguracion(
        userProfile?.empresa_id,
        formData
      );
      if (formData.sifenApiKey.trim()) {
        setApiKeyConfigurada(true);
        setFormData((prev) => ({ ...prev, sifenApiKey: '' }));
      }
      if (typeof onEmpresaUpdated === 'function' && empresaActualizada) {
        onEmpresaUpdated(empresaActualizada);
      }
      showStatus('Datos fiscales y configuración SIFEN guardados', 'success');
    } catch (error) {
      showStatus(error.message || 'No se pudo guardar la configuración', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={PRODUCT_CONFIG.branding.primaryDark}
      />

      <View style={styles.header}>
        <View style={{ flex: 1, marginRight: SPACING.sm }}>
          <Text style={styles.headerTitle}>Datos Fiscales y SIFEN</Text>
          <Text style={styles.headerSubtitle}>
            Identidad del comercio y conexión con Sifende
          </Text>
        </View>
        <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
          <Text style={styles.closeBtnText}>✕</Text>
        </TouchableOpacity>
      </View>

      {statusMessage.text !== '' && (
        <View
          style={[
            styles.statusBanner,
            statusMessage.type === 'error'
              ? styles.statusError
              : styles.statusSuccess,
          ]}
        >
          <Text style={styles.statusText}>{statusMessage.text}</Text>
        </View>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* SECCIÓN 1: DATOS COMERCIALES Y FISCALES */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Identidad Fiscal del Local</Text>
            <Text style={styles.sectionSub}>
              Estos datos aparecen en el encabezado de cada ticket y factura emitida.
            </Text>

            <Text style={styles.fieldLabel}>Nombre de Fantasía *</Text>
            <TextInput
              style={styles.fieldInput}
              value={formData.nombreFantasia}
              onChangeText={(v) =>
                setFormData((p) => ({ ...p, nombreFantasia: v }))
              }
            />

            <Text style={styles.fieldLabel}>Razón Social *</Text>
            <TextInput
              style={styles.fieldInput}
              value={formData.razonSocial}
              onChangeText={(v) => setFormData((p) => ({ ...p, razonSocial: v }))}
            />

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>RUC *</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={formData.ruc}
                  onChangeText={(v) => setFormData((p) => ({ ...p, ruc: v }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Timbrado N°</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={formData.timbrado}
                  onChangeText={(v) => setFormData((p) => ({ ...p, timbrado: v }))}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>Vigencia del Timbrado</Text>
            <TextInput
              style={styles.fieldInput}
              value={formData.vigenciaTimbrado}
              onChangeText={(v) =>
                setFormData((p) => ({ ...p, vigenciaTimbrado: v }))
              }
            />

            <Text style={styles.fieldLabel}>Dirección del Local</Text>
            <TextInput
              style={styles.fieldInput}
              value={formData.direccion}
              onChangeText={(v) => setFormData((p) => ({ ...p, direccion: v }))}
            />

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Teléfono</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={formData.telefono}
                  onChangeText={(v) => setFormData((p) => ({ ...p, telefono: v }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Actividad Económica</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={formData.actividad}
                  onChangeText={(v) =>
                    setFormData((p) => ({ ...p, actividad: v }))
                  }
                />
              </View>
            </View>
          </View>

          {/* SECCIÓN 2: FACTURACIÓN ELECTRÓNICA SIFEN / SIFENDE */}
          <View style={styles.card}>
            <View style={styles.switchHeaderRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.sectionTitle}>
                  Facturación Electrónica SIFEN
                </Text>
                <Text style={styles.sectionSub}>
                  Envía cada venta automáticamente a la API de Sifende (DNIT).
                </Text>
              </View>
              <Switch
                value={formData.sifenHabilitado}
                onValueChange={(val) =>
                  setFormData((p) => ({ ...p, sifenHabilitado: val }))
                }
                trackColor={{
                  false: '#D1D5DB',
                  true: PRODUCT_CONFIG.branding.primaryBright,
                }}
                thumbColor={
                  formData.sifenHabilitado
                    ? PRODUCT_CONFIG.branding.primaryDark
                    : '#F9FAFB'
                }
              />
            </View>

            <Text style={styles.fieldLabel}>Ambiente de Emisión</Text>
            <View style={styles.ambienteList}>
              {AMBIENTES_SIFEN.map((amb) => {
                const selected = formData.sifenAmbiente === amb.id;
                return (
                  <TouchableOpacity
                    key={amb.id}
                    style={[
                      styles.ambientePill,
                      selected && styles.ambientePillActive,
                    ]}
                    onPress={() =>
                      setFormData((p) => ({ ...p, sifenAmbiente: amb.id }))
                    }
                  >
                    <Text
                      style={[
                        styles.ambientePillText,
                        selected && styles.ambientePillTextActive,
                      ]}
                    >
                      {amb.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Establecimiento (ej. 1)</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={formData.sifenEstablecimiento}
                  onChangeText={(v) =>
                    setFormData((p) => ({
                      ...p,
                      sifenEstablecimiento: v.replace(/\D/g, ''),
                    }))
                  }
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Punto de Expedición (ej. 1)</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={formData.sifenPuntoExpedicion}
                  onChangeText={(v) =>
                    setFormData((p) => ({
                      ...p,
                      sifenPuntoExpedicion: v.replace(/\D/g, ''),
                    }))
                  }
                  keyboardType="numeric"
                />
              </View>
            </View>

            <View style={styles.apiKeyHeader}>
              <Text style={styles.fieldLabel}>API Key de Sifende</Text>
              <View
                style={[
                  styles.keyStatusBadge,
                  apiKeyConfigurada
                    ? styles.keyStatusBadgeOk
                    : styles.keyStatusBadgeWarn,
                ]}
              >
                <Text
                  style={[
                    styles.keyStatusText,
                    apiKeyConfigurada
                      ? styles.keyStatusTextOk
                      : styles.keyStatusTextWarn,
                  ]}
                >
                  {apiKeyConfigurada ? 'KEY GUARDADA' : 'SIN KEY PROPIA'}
                </Text>
              </View>
            </View>
            <TextInput
              style={styles.fieldInput}
              placeholder={
                apiKeyConfigurada
                  ? 'Dejá vacío para mantener la API Key actual'
                  : 'Pegá sk_sandbox_..., sk_test_... o sk_live_...'
              }
              placeholderTextColor={POS_COLORS.muted}
              value={formData.sifenApiKey}
              onChangeText={(v) => setFormData((p) => ({ ...p, sifenApiKey: v }))}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <Text style={styles.securityNote}>
              La API Key se almacena cifrada en tabla privada del servidor; nunca se
              expone en el navegador ni en la app móvil.
            </Text>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.saveBtn, saving && { opacity: 0.65 }]}
            onPress={handleGuardar}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveBtnText}>Guardar Configuración</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: POS_COLORS.canvas,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    backgroundColor: PRODUCT_CONFIG.branding.primaryDark,
    backgroundImage:
      'linear-gradient(110deg, #07130D 0%, #183B2A 58%, #244B35 100%)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.10)',
    elevation: 7,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(232, 242, 235, 0.75)',
    marginTop: 2,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  statusBanner: {
    marginHorizontal: SPACING.md,
    marginTop: SPACING.sm,
    padding: SPACING.sm,
    borderRadius: BORDER_RADIUS.sm,
    alignItems: 'center',
  },
  statusSuccess: {
    backgroundColor: POS_COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#C7DDCE',
  },
  statusError: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#F2C4C8',
  },
  statusText: {
    color: POS_COLORS.ink,
    fontWeight: '700',
    fontSize: 13,
    textAlign: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  card: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 16,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h3,
    color: POS_COLORS.ink,
    fontWeight: '800',
    fontSize: 16,
  },
  sectionSub: {
    fontSize: 12,
    color: POS_COLORS.muted,
    marginTop: 2,
    marginBottom: 8,
  },
  switchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldLabel: {
    color: POS_COLORS.muted,
    fontWeight: '800',
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginTop: SPACING.sm,
    marginBottom: 5,
  },
  fieldInput: {
    height: 44,
    backgroundColor: POS_COLORS.surface,
    borderColor: POS_COLORS.line,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: SPACING.md,
    color: POS_COLORS.ink,
    fontSize: 14,
  },
  ambienteList: {
    gap: 6,
    marginTop: 2,
  },
  ambientePill: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  ambientePillActive: {
    backgroundColor: POS_COLORS.primarySoft,
    borderColor: POS_COLORS.primary,
  },
  ambientePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: POS_COLORS.muted,
  },
  ambientePillTextActive: {
    color: POS_COLORS.primaryDark,
    fontWeight: '800',
  },
  apiKeyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.sm,
    marginBottom: 5,
  },
  keyStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  keyStatusBadgeOk: {
    backgroundColor: '#ECFDF5',
  },
  keyStatusBadgeWarn: {
    backgroundColor: '#FFF8E8',
  },
  keyStatusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  keyStatusTextOk: {
    color: '#047857',
  },
  keyStatusTextWarn: {
    color: '#A66A16',
  },
  securityNote: {
    fontSize: 11,
    color: POS_COLORS.muted,
    marginTop: 6,
    lineHeight: 16,
  },
  footer: {
    padding: SPACING.md,
    backgroundColor: POS_COLORS.surfaceStrong,
    borderTopWidth: 1,
    borderTopColor: POS_COLORS.line,
  },
  saveBtn: {
    backgroundColor: POS_COLORS.primaryDark,
    height: 50,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
