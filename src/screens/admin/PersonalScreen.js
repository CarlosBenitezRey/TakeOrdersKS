import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  FlatList,
  TextInput,
  ActivityIndicator,
  Modal,
  SafeAreaView,
  Platform,
  StatusBar,
  ScrollView,
  KeyboardAvoidingView,
  Switch,
} from 'react-native';
import empleadoService, {
  ROLES_DISPONIBLES,
  ROLES_CON_ACCESO_DEFAULT,
} from '../../services/EmpleadoService';
import productService from '../../services/ProductService';
import {
  COLORS,
  POS_COLORS,
  SPACING,
  BORDER_RADIUS,
  TYPOGRAPHY,
} from '../../theme/theme';
import { PRODUCT_CONFIG } from '../../config/productConfig';
import {
  ROLE_IDS,
  resolveRoleId,
  getRoleCode,
  getRoleLabel,
  isSuperAdminRole,
} from '../../config/roles';
import { resolvePlan } from '../../config/plans';
import {
  formatDateDDMMYYYY,
  todayDDMMYYYY,
  maskDateInputDDMMYYYY,
} from '../../utils/dateFormat';
import PremiumLoader from '../../components/PremiumLoader';
import InteractiveCard from '../../components/InteractiveCard';

// ─── Constantes de UI ─────────────────────────────────────────────────────────

const FORM_INICIAL = {
  nombre: '',
  rolId: ROLE_IDS.CAJERO,
  rol: 'cajero',
  sucursalId: null,
  sueldoBase: '',
  telefono: '',
  fechaIngreso: todayDDMMYYYY(),
  tieneAcceso: true,
  email: '',
  password: '',
};

const ROL_COLORES = {
  cajero: { bg: POS_COLORS.primarySoft, text: POS_COLORS.primaryDark },
  cocinero: { bg: '#FFF8E8', text: '#A66A16' },
  delivery: { bg: '#E0F2FE', text: '#0369A1' },
  mozo: { bg: '#F0F9FF', text: '#0369A1' },
  supervisor: { bg: '#EEF2FF', text: '#4338CA' },
  admin: { bg: '#ECFDF5', text: '#047857' },
  superadmin: { bg: 'rgba(92, 139, 248, 0.15)', text: '#5c8bf8' },
};

const formatPrice = (value) =>
  Number(value || 0).toLocaleString('es-AR');

// ─── Componente Principal ─────────────────────────────────────────────────────

export default function PersonalScreen({
  userProfile,
  onClose,
  initialOpenForm = false,
}) {
  const [empleados, setEmpleados] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [rolesCatalogo, setRolesCatalogo] = useState(ROLES_DISPONIBLES);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState({ text: '', type: '' });

  // Estado del modal de formulario (agregar / editar)
  const [isFormVisible, setIsFormVisible] = useState(Boolean(initialOpenForm));
  const [empleadoEditando, setEmpleadoEditando] = useState(null); // null = nuevo
  const [formData, setFormData] = useState(FORM_INICIAL);
  const [accesoTocadoManual, setAccesoTocadoManual] = useState(false);
  const [savingForm, setSavingForm] = useState(false);

  // Estado del modal de confirmación de baja
  const [empleadoADarDeBaja, setEmpleadoADarDeBaja] = useState(null);

  const esSuperAdmin = isSuperAdminRole(userProfile);
  const planActual = resolvePlan(userProfile);
  const rolesPermitidos = rolesCatalogo.filter(
    (r) => esSuperAdmin || Number(r.id) !== ROLE_IDS.SUPERADMIN
  );
  const conAccesoActivo = empleados.filter(
    (e) => (e.usuario_id || e.usuario?.id) && e.usuario?.activo !== false
  ).length;

  // ─── Carga de datos ─────────────────────────────────────────────────────────

  useEffect(() => {
    cargarDatos();
  }, []);

  useEffect(() => {
    if (initialOpenForm) {
      setEmpleadoEditando(null);
      setFormData(FORM_INICIAL);
      setIsFormVisible(true);
    }
  }, [initialOpenForm]);

  const cargarDatos = async () => {
    try {
      setLoading(true);
      const [listaEmpleados, listaSucursales, listaRoles] = await Promise.all([
        empleadoService.getEmpleados(null),
        productService.getSucursales(),
        empleadoService.getRolesDisponibles(),
      ]);
      setEmpleados(listaEmpleados);
      setSucursales(listaSucursales);
      if (Array.isArray(listaRoles) && listaRoles.length > 0) {
        setRolesCatalogo(listaRoles);
      }
    } catch (error) {
      console.error('Error al cargar personal en PersonalScreen:', error);
      showStatus(error.message || 'Error al cargar personal', 'error');
    } finally {
      setLoading(false);
    }
  };

  // ─── Handlers de formulario ──────────────────────────────────────────────────

  const abrirFormNuevo = () => {
    setEmpleadoEditando(null);
    setFormData(FORM_INICIAL);
    setAccesoTocadoManual(false);
    setIsFormVisible(true);
  };

  const abrirFormEditar = (empleado) => {
    const rolId = resolveRoleId(empleado);
    const tieneUsuario = Boolean(empleado.usuario_id || empleado.usuario?.id);
    const accesoActivo = tieneUsuario && empleado.usuario?.activo !== false;
    setEmpleadoEditando(empleado);
    setAccesoTocadoManual(true);
    setFormData({
      nombre: empleado.nombre || '',
      rolId,
      rol: getRoleCode(rolId),
      sucursalId: empleado.sucursal_id || null,
      sueldoBase: String(empleado.sueldo_base || ''),
      telefono: empleado.telefono || '',
      fechaIngreso: empleado.fecha_ingreso
        ? formatDateDDMMYYYY(empleado.fecha_ingreso)
        : todayDDMMYYYY(),
      tieneAcceso: accesoActivo,
      email: empleado.usuario?.email || '',
      password: '',
    });
    setIsFormVisible(true);
  };

  const cerrarForm = () => {
    setIsFormVisible(false);
    setEmpleadoEditando(null);
    setFormData(FORM_INICIAL);
    setAccesoTocadoManual(false);
  };

  const handleGuardar = async () => {
    try {
      setSavingForm(true);
      if (empleadoEditando) {
        await empleadoService.actualizarEmpleado(
          empleadoEditando.id,
          formData,
          empleadoEditando
        );
        await cargarDatos();
        showStatus('Empleado actualizado correctamente', 'success');
      } else {
        await empleadoService.crearEmpleado(formData);
        await cargarDatos(); // Recargar para obtener el JOIN con sucursales y usuarios
        showStatus(
          formData.tieneAcceso
            ? 'Empleado y acceso al sistema creados correctamente'
            : 'Empleado agregado correctamente',
          'success'
        );
      }
      cerrarForm();
    } catch (error) {
      showStatus(error.message, 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const handleDarDeBaja = async () => {
    if (!empleadoADarDeBaja) return;
    try {
      await empleadoService.darDeBaja(empleadoADarDeBaja);
      setEmpleados((prev) => prev.filter((e) => e.id !== empleadoADarDeBaja.id));
      setEmpleadoADarDeBaja(null);
      showStatus('Empleado dado de baja correctamente', 'success');
    } catch (error) {
      showStatus('Error al dar de baja al empleado', 'error');
      setEmpleadoADarDeBaja(null);
    }
  };

  // ─── Utilidades ──────────────────────────────────────────────────────────────

  const showStatus = (text, type = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage({ text: '', type: '' }), 3500);
  };

  const getRolColor = (entityOrRole) => {
    const codigo = getRoleCode(entityOrRole);
    return ROL_COLORES[codigo] || { bg: POS_COLORS.surface, text: POS_COLORS.muted };
  };

  // ─── Render de tarjeta de empleado ───────────────────────────────────────────

  const renderEmpleado = ({ item }) => {
    const rolColor = getRolColor(item);
    const tieneUsuario = Boolean(item.usuario_id || item.usuario?.id);
    const accesoActivo = tieneUsuario && item.usuario?.activo !== false;

    return (
      <InteractiveCard
        style={styles.empleadoCardWrapper}
        hoverStyle={styles.empleadoCardHover}
        hoverScale={1.01}
        liftY={-2}
      >
        <View style={styles.empleadoCard}>
        {/* Avatar inicial */}
        <View style={styles.avatarContainer}>
          <Text style={styles.avatarText}>
            {item.nombre?.charAt(0).toUpperCase() || '?'}
          </Text>
        </View>

        {/* Datos del empleado */}
        <View style={styles.empleadoInfo}>
          <Text style={styles.empleadoNombre} numberOfLines={1}>
            {item.nombre}
          </Text>

          <View style={styles.empleadoMeta}>
            {/* Badge de rol */}
            <View style={[styles.rolBadge, { backgroundColor: rolColor.bg }]}>
              <Text style={[styles.rolBadgeText, { color: rolColor.text }]}>
                {getRoleLabel(item).toUpperCase()}
              </Text>
            </View>
            {/* Sucursal */}
            {(item.sucursales?.nombre || sucursales.find((s) => s.id === item.sucursal_id)?.nombre) ? (
              <View style={styles.sucursalBadge}>
                <Text style={styles.sucursalText} numberOfLines={1}>
                  {item.sucursales?.nombre || sucursales.find((s) => s.id === item.sucursal_id)?.nombre}
                </Text>
              </View>
            ) : null}
            {/* Estado de acceso al sistema */}
            <View
              style={[
                styles.accesoBadge,
                accesoActivo
                  ? styles.accesoBadgeActivo
                  : tieneUsuario
                    ? styles.accesoBadgePausado
                    : styles.accesoBadgeNomina,
              ]}
            >
              <Text
                style={[
                  styles.accesoBadgeText,
                  accesoActivo
                    ? styles.accesoBadgeTextActivo
                    : tieneUsuario
                      ? styles.accesoBadgeTextPausado
                      : styles.accesoBadgeTextNomina,
                ]}
              >
                {accesoActivo
                  ? 'Acceso activo'
                  : tieneUsuario
                    ? 'Acceso pausado'
                    : 'Solo nómina'}
              </Text>
            </View>
          </View>

          {/* Correo vinculado */}
          {item.usuario?.email ? (
            <Text style={styles.emailText} numberOfLines={1}>
              {item.usuario.email}
            </Text>
          ) : null}

          {/* Sueldo */}
          {Number(item.sueldo_base) > 0 ? (
            <Text style={styles.sueldoText}>
              Gs. {formatPrice(item.sueldo_base)} / mes
            </Text>
          ) : null}

          {/* Teléfono */}
          {item.telefono ? (
            <Text style={styles.telefonoText}>Tel: {item.telefono}</Text>
          ) : null}
        </View>

        {/* Acciones */}
        <View style={styles.empleadoAcciones}>
          <TouchableOpacity
            style={[styles.accionBtn, styles.accionEditar]}
            onPress={() => abrirFormEditar(item)}
          >
            <Text style={styles.accionEditarText}>Editar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.accionBtn, styles.accionBaja]}
            onPress={() => setEmpleadoADarDeBaja(item)}
          >
            <Text style={styles.accionBajaText}>Eliminar</Text>
          </TouchableOpacity>
        </View>
        </View>
      </InteractiveCard>
    );
  };

  // ─── Render Principal ─────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={PRODUCT_CONFIG.branding.primaryDark}
      />

      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Personal y Accesos</Text>
          <Text style={styles.headerSubtitle}>
            {empleados.length} empleado{empleados.length !== 1 ? 's' : ''} · {conAccesoActivo}
            {planActual?.max_usuarios ? ` / ${planActual.max_usuarios}` : ''} con acceso
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.btnAgregar} onPress={abrirFormNuevo}>
            <Text style={styles.btnAgregarText}>+ Agregar</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnCerrar} onPress={onClose}>
            <Text style={styles.btnCerrarText}>✕</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* STATUS BANNER */}
      {statusMessage.text !== '' && !isFormVisible && (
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

      {/* LISTA DE EMPLEADOS */}
      {loading ? (
        <PremiumLoader
          message="Cargando personal"
          detail="Sincronizando empleados y sucursales"
        />
      ) : empleados.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Text style={styles.emptyIconLetter}>P</Text>
          </View>
          <Text style={styles.emptyTitle}>Sin personal registrado</Text>
          <Text style={styles.emptySubtitle}>
            Agregá tu primer empleado con el botón "+ Agregar"
          </Text>
        </View>
      ) : (
        <FlatList
          data={empleados}
          keyExtractor={(item) => String(item.id || Math.random())}
          renderItem={renderEmpleado}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* ── MODAL: FORMULARIO AGREGAR / EDITAR ─────────────────────────────── */}
      <Modal
        visible={isFormVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={cerrarForm}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.formModal}>
            {/* Header del modal */}
            <View style={styles.formModalHeader}>
              <Text style={styles.formModalTitle}>
                {empleadoEditando ? 'Editar Empleado' : 'Nuevo Empleado'}
              </Text>
              <TouchableOpacity
                style={styles.formModalCloseBtn}
                onPress={cerrarForm}
              >
                <Text style={styles.formModalClose}>✕</Text>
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

            <ScrollView
              style={styles.formScroll}
              contentContainerStyle={styles.formScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Nombre */}
              <Text style={styles.fieldLabel}>Nombre completo *</Text>
              <TextInput
                style={styles.fieldInput}
                placeholder="Ej. Juan García"
                placeholderTextColor={POS_COLORS.muted}
                value={formData.nombre}
                onChangeText={(v) => setFormData((p) => ({ ...p, nombre: v }))}
                autoCapitalize="words"
              />

              {/* Rol */}
              <Text style={styles.fieldLabel}>Rol *</Text>
              <View style={styles.rolSelector}>
                {rolesPermitidos.map((r) => {
                  const isSelected = Number(formData.rolId) === Number(r.id);
                  const color = getRolColor(r.id);
                  return (
                    <TouchableOpacity
                      key={r.id || r.value}
                      style={[
                        styles.rolOption,
                        isSelected && { backgroundColor: color.bg, borderColor: color.text },
                      ]}
                      onPress={() =>
                        setFormData((p) => ({
                          ...p,
                          rolId: r.id,
                          rol: r.codigo || r.value,
                          tieneAcceso:
                            !empleadoEditando && !accesoTocadoManual
                              ? ROLES_CON_ACCESO_DEFAULT.includes(Number(r.id))
                              : p.tieneAcceso,
                        }))
                      }
                    >
                      <Text
                        style={[
                          styles.rolOptionText,
                          isSelected && { color: color.text, fontWeight: '800' },
                        ]}
                      >
                        {r.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Sucursal */}
              <Text style={styles.fieldLabel}>Sucursal</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.sucursalSelector}
              >
                <TouchableOpacity
                  style={[
                    styles.sucursalOption,
                    !formData.sucursalId && styles.sucursalOptionSelected,
                  ]}
                  onPress={() => setFormData((p) => ({ ...p, sucursalId: null }))}
                >
                  <Text
                    style={[
                      styles.sucursalOptionText,
                      !formData.sucursalId && styles.sucursalOptionTextSelected,
                    ]}
                  >
                    Global
                  </Text>
                </TouchableOpacity>
                {sucursales.map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    style={[
                      styles.sucursalOption,
                      formData.sucursalId === s.id && styles.sucursalOptionSelected,
                    ]}
                    onPress={() => setFormData((p) => ({ ...p, sucursalId: s.id }))}
                  >
                    <Text
                      style={[
                        styles.sucursalOptionText,
                        formData.sucursalId === s.id && styles.sucursalOptionTextSelected,
                      ]}
                    >
                      {s.nombre}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Sueldo Base */}
              <Text style={styles.fieldLabel}>Sueldo Base (Gs.)</Text>
              <TextInput
                style={styles.fieldInput}
                placeholder="Ej. 2500000"
                placeholderTextColor={POS_COLORS.muted}
                value={formData.sueldoBase}
                onChangeText={(v) =>
                  setFormData((p) => ({ ...p, sueldoBase: v.replace(/\D/g, '') }))
                }
                keyboardType="numeric"
              />

              {/* Teléfono */}
              <Text style={styles.fieldLabel}>Teléfono (opcional)</Text>
              <TextInput
                style={styles.fieldInput}
                placeholder="Ej. 0981 123 456"
                placeholderTextColor={POS_COLORS.muted}
                value={formData.telefono}
                onChangeText={(v) => setFormData((p) => ({ ...p, telefono: v }))}
                keyboardType="phone-pad"
              />

              {/* Fecha de ingreso */}
              <Text style={styles.fieldLabel}>Fecha de Ingreso (dd/mm/aaaa)</Text>
              <TextInput
                style={styles.fieldInput}
                placeholder="Ej. 15/01/2025"
                placeholderTextColor={POS_COLORS.muted}
                value={formData.fechaIngreso}
                onChangeText={(v) =>
                  setFormData((p) => ({
                    ...p,
                    fechaIngreso: maskDateInputDDMMYYYY(v),
                  }))
                }
                keyboardType="numeric"
                maxLength={10}
              />

              {/* Sección unificada: Acceso al sistema */}
              <View style={styles.accesoSection}>
                <View style={styles.accesoSwitchRow}>
                  <View style={styles.accesoSwitchInfo}>
                    <Text style={styles.accesoSectionTitle}>Acceso al sistema</Text>
                    <Text style={styles.accesoSectionSubtitle}>
                      {empleadoEditando?.usuario_id || empleadoEditando?.usuario?.id
                        ? 'Activá o pausá el inicio de sesión de este empleado'
                        : 'Creá su cuenta para que pueda iniciar sesión con su rol'}
                    </Text>
                  </View>
                  <Switch
                    value={Boolean(formData.tieneAcceso)}
                    onValueChange={(val) => {
                      setAccesoTocadoManual(true);
                      setFormData((p) => ({ ...p, tieneAcceso: val }));
                    }}
                    trackColor={{ false: '#D1D9D4', true: '#86B89A' }}
                    thumbColor={formData.tieneAcceso ? POS_COLORS.primaryDark : '#FFFFFF'}
                  />
                </View>

                {formData.tieneAcceso ? (
                  <View style={styles.accesoFields}>
                    <Text style={styles.fieldLabel}>Correo electrónico *</Text>
                    <TextInput
                      style={[
                        styles.fieldInput,
                        Boolean(empleadoEditando?.usuario_id || empleadoEditando?.usuario?.id) &&
                          styles.fieldInputDisabled,
                      ]}
                      placeholder="Ej. juan@milocal.com"
                      placeholderTextColor={POS_COLORS.muted}
                      value={formData.email}
                      onChangeText={(v) => setFormData((p) => ({ ...p, email: v }))}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      editable={!Boolean(empleadoEditando?.usuario_id || empleadoEditando?.usuario?.id)}
                    />

                    <Text style={styles.fieldLabel}>
                      {empleadoEditando?.usuario_id || empleadoEditando?.usuario?.id
                        ? 'Nueva contraseña (dejar vacío para mantener la actual)'
                        : 'Contraseña inicial *'}
                    </Text>
                    <TextInput
                      style={styles.fieldInput}
                      placeholder="Mínimo 6 caracteres"
                      placeholderTextColor={POS_COLORS.muted}
                      value={formData.password}
                      onChangeText={(v) => setFormData((p) => ({ ...p, password: v }))}
                      secureTextEntry
                      autoCapitalize="none"
                    />
                  </View>
                ) : (empleadoEditando?.usuario_id || empleadoEditando?.usuario?.id) ? (
                  <Text style={styles.accesoPausedHint}>
                    El inicio de sesión de esta cuenta quedará pausado al guardar, pero se conservará todo su historial.
                  </Text>
                ) : null}
              </View>
            </ScrollView>

            {/* Botón Guardar */}
            <View style={styles.formFooter}>
              <TouchableOpacity
                style={[styles.btnGuardar, savingForm && styles.btnGuardarDisabled]}
                onPress={handleGuardar}
                disabled={savingForm}
              >
                {savingForm ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.btnGuardarText}>
                    {empleadoEditando ? 'Guardar Cambios' : 'Agregar Empleado'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── MODAL: CONFIRMACIÓN DE BAJA ─────────────────────────────────────── */}
      <Modal
        visible={empleadoADarDeBaja !== null}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setEmpleadoADarDeBaja(null)}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmBox}>
            <Text style={styles.confirmTitle}>¿Dar de baja al empleado?</Text>
            <Text style={styles.confirmNombre}>
              {empleadoADarDeBaja?.nombre}
            </Text>
            <Text style={styles.confirmText}>
              El empleado dejará de aparecer en la lista activa
              {(empleadoADarDeBaja?.usuario_id || empleadoADarDeBaja?.usuario?.id)
                ? ' y se desactivará su acceso al sistema'
                : ''}. Sus datos históricos se conservan para registros de salarios y reportes.
            </Text>
            <View style={styles.confirmButtons}>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnCancel]}
                onPress={() => setEmpleadoADarDeBaja(null)}
              >
                <Text style={styles.confirmBtnCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnDelete]}
                onPress={handleDarDeBaja}
              >
                <Text style={styles.confirmBtnDeleteText}>Sí, dar de baja</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: POS_COLORS.canvas,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },

  // Header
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
    shadowColor: '#07130D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  btnAgregar: {
    backgroundColor: PRODUCT_CONFIG.branding.primaryBright,
    paddingVertical: 9,
    paddingHorizontal: SPACING.md,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  btnAgregarText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  btnCerrar: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  btnCerrarText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  // Status Banner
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
    ...TYPOGRAPHY.body,
    color: POS_COLORS.ink,
    fontWeight: '700',
    fontSize: 13,
  },

  // Empty
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: POS_COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#C7DDCE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  emptyIconLetter: {
    fontSize: 26,
    fontWeight: '900',
    color: POS_COLORS.primaryDark,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: POS_COLORS.ink,
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  emptySubtitle: {
    color: POS_COLORS.muted,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },

  // Lista
  listContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xl * 2,
  },

  // Tarjeta de empleado
  empleadoCardWrapper: {
    borderRadius: 14,
    marginBottom: SPACING.md,
    backgroundColor: POS_COLORS.surfaceStrong,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    // Sombra iOS
    shadowColor: '#17221B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    // Sombra Android
    elevation: 2,
  },
  empleadoCardHover: {
    borderColor: '#B5D2BE',
  },
  empleadoCard: {
    borderRadius: 14,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarContainer: {
    width: 52,
    height: 52,
    borderRadius: BORDER_RADIUS.round,
    backgroundColor: POS_COLORS.primaryDark,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
    flexShrink: 0,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  empleadoInfo: {
    flex: 1,
  },
  empleadoNombre: {
    ...TYPOGRAPHY.body,
    fontWeight: '800',
    color: POS_COLORS.ink,
    marginBottom: 4,
  },
  empleadoMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  rolBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BORDER_RADIUS.sm,
  },
  rolBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sucursalBadge: {
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  sucursalText: {
    ...TYPOGRAPHY.caption,
    color: POS_COLORS.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  accesoBadge: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
  },
  accesoBadgeActivo: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  accesoBadgePausado: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  accesoBadgeNomina: {
    backgroundColor: POS_COLORS.surface,
    borderColor: POS_COLORS.line,
  },
  accesoBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  accesoBadgeTextActivo: {
    color: '#047857',
  },
  accesoBadgeTextPausado: {
    color: '#B45309',
  },
  accesoBadgeTextNomina: {
    color: POS_COLORS.muted,
  },
  emailText: {
    ...TYPOGRAPHY.caption,
    color: POS_COLORS.muted,
    fontSize: 12,
    marginTop: 2,
  },
  sueldoText: {
    ...TYPOGRAPHY.caption,
    color: POS_COLORS.primaryDark,
    fontWeight: '800',
    marginTop: 2,
  },
  telefonoText: {
    ...TYPOGRAPHY.caption,
    color: POS_COLORS.muted,
    marginTop: 2,
  },
  empleadoAcciones: {
    flexDirection: 'column',
    gap: SPACING.xs,
    marginLeft: SPACING.sm,
  },
  accionBtn: {
    minWidth: 64,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  accionEditar: {
    backgroundColor: POS_COLORS.primarySoft,
    borderColor: '#C7DDCE',
  },
  accionEditarText: {
    fontSize: 12,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
  accionBaja: {
    backgroundColor: '#FFF1F2',
    borderColor: '#F2C4C8',
  },
  accionBajaText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#BE123C',
  },

  // Modal de formulario
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 13, 0.76)',
    justifyContent: 'flex-end',
  },
  formModal: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '92%',
    paddingBottom: Platform.OS === 'ios' ? 32 : 18,
    overflow: 'hidden',
  },
  formModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: POS_COLORS.line,
    backgroundColor: 'transparent',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  formModalTitle: {
    ...TYPOGRAPHY.h3,
    color: POS_COLORS.ink,
    fontWeight: '800',
  },
  formModalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    justifyContent: 'center',
    alignItems: 'center',
  },
  formModalClose: {
    color: POS_COLORS.muted,
    fontSize: 16,
    fontWeight: '700',
  },
  formScroll: {
    flex: 1,
  },
  formScrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.sm,
  },

  // Campos del formulario
  fieldLabel: {
    color: POS_COLORS.muted,
    fontWeight: '800',
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 6,
    marginTop: SPACING.md,
  },
  fieldInput: {
    height: 46,
    backgroundColor: POS_COLORS.surface,
    borderColor: POS_COLORS.line,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: SPACING.md,
    color: POS_COLORS.ink,
    fontSize: 14,
  },
  fieldInputDisabled: {
    opacity: 0.65,
  },
  accesoSection: {
    marginTop: SPACING.lg,
    padding: SPACING.md,
    borderRadius: 14,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  accesoSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  accesoSwitchInfo: {
    flex: 1,
  },
  accesoSectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: POS_COLORS.ink,
  },
  accesoSectionSubtitle: {
    fontSize: 12,
    color: POS_COLORS.muted,
    marginTop: 2,
    lineHeight: 17,
  },
  accesoFields: {
    marginTop: SPACING.xs,
  },
  accesoPausedHint: {
    marginTop: SPACING.sm,
    fontSize: 12,
    color: '#B45309',
    fontWeight: '600',
    lineHeight: 17,
  },

  // Selector de rol
  rolSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rolOption: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  rolOptionText: {
    fontSize: 13,
    color: POS_COLORS.muted,
    fontWeight: '600',
  },

  // Selector de sucursal
  sucursalSelector: {
    gap: 8,
    paddingVertical: 4,
  },
  sucursalOption: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  sucursalOptionSelected: {
    backgroundColor: POS_COLORS.primarySoft,
    borderColor: POS_COLORS.primary,
  },
  sucursalOptionText: {
    fontSize: 13,
    color: POS_COLORS.muted,
    fontWeight: '600',
  },
  sucursalOptionTextSelected: {
    color: POS_COLORS.primaryDark,
    fontWeight: '800',
  },

  // Footer del formulario
  formFooter: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: POS_COLORS.line,
  },
  btnGuardar: {
    backgroundColor: POS_COLORS.primaryDark,
    borderRadius: 13,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnGuardarDisabled: {
    opacity: 0.6,
  },
  btnGuardarText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Modal de confirmación de baja
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 13, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  confirmBox: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 22,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  confirmEmoji: {
    fontSize: 52,
    marginBottom: SPACING.sm,
  },
  confirmTitle: {
    ...TYPOGRAPHY.h2,
    textAlign: 'center',
    marginBottom: SPACING.xs,
    color: POS_COLORS.ink,
    fontWeight: '800',
  },
  confirmNombre: {
    ...TYPOGRAPHY.body,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
    marginBottom: SPACING.md,
    textAlign: 'center',
  },
  confirmText: {
    ...TYPOGRAPHY.bodyMuted,
    textAlign: 'center',
    marginBottom: SPACING.lg,
    lineHeight: 20,
    color: POS_COLORS.muted,
  },
  confirmButtons: {
    flexDirection: 'row',
    width: '100%',
    gap: SPACING.sm,
  },
  confirmBtn: {
    flex: 1,
    height: 46,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmBtnCancel: {
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  confirmBtnCancelText: {
    color: POS_COLORS.muted,
    fontWeight: '700',
  },
  confirmBtnDelete: {
    backgroundColor: COLORS.danger,
  },
  confirmBtnDeleteText: {
    color: COLORS.textLight,
    fontWeight: '800',
  },
});
