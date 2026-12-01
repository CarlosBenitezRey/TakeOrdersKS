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
} from 'react-native';
import usuarioService from '../../services/UsuarioService';
import productService from '../../services/ProductService';
import {
  ROLE_IDS,
  ROLES_CATALOG,
  resolveRoleId,
  getRoleCode,
  getRoleLabel,
  isSuperAdminRole,
} from '../../config/roles';
import { resolvePlan, hasPlanModule } from '../../config/plans';
import { PRODUCT_CONFIG } from '../../config/productConfig';
import {
  POS_COLORS,
  SPACING,
  BORDER_RADIUS,
  TYPOGRAPHY,
} from '../../theme/theme';
import PremiumLoader from '../../components/PremiumLoader';

const ROLES_ACCESO = ROLES_CATALOG.filter((r) =>
  [
    ROLE_IDS.ADMIN,
    ROLE_IDS.CAJERO,
    ROLE_IDS.COCINERO,
    ROLE_IDS.DELIVERY,
    ROLE_IDS.SUPERADMIN,
  ].includes(r.id)
);

const ROL_COLORES = {
  cajero: { bg: POS_COLORS.primarySoft, text: POS_COLORS.primaryDark },
  cocinero: { bg: '#FFF8E8', text: '#A66A16' },
  delivery: { bg: '#E0F2FE', text: '#0369A1' },
  admin: { bg: '#ECFDF5', text: '#047857' },
  superadmin: { bg: 'rgba(92, 139, 248, 0.15)', text: '#3B6FD8' },
};

const FORM_INICIAL = {
  nombre: '',
  email: '',
  password: '',
  rolId: ROLE_IDS.CAJERO,
  sucursalId: null,
};

export default function UsuariosScreen({ userProfile, onClose }) {
  const [usuarios, setUsuarios] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState({ text: '', type: '' });

  // Modal crear / editar
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [formData, setFormData] = useState(FORM_INICIAL);
  const [savingForm, setSavingForm] = useState(false);

  // Modal confirmación eliminar + loader
  const [usuarioAEliminar, setUsuarioAEliminar] = useState(null);
  const [eliminandoId, setEliminandoId] = useState(null);

  const esSuperAdmin = isSuperAdminRole(userProfile);
  const planActual = resolvePlan(userProfile);
  const puedeDelivery = hasPlanModule(userProfile, 'delivery');
  const maxUsuarios = planActual?.max_usuarios ?? null;

  const rolesPermitidos = ROLES_ACCESO.filter((r) => {
    if (r.id === ROLE_IDS.SUPERADMIN && !esSuperAdmin) return false;
    if (r.id === ROLE_IDS.DELIVERY && !puedeDelivery) return false;
    return true;
  });

  const usuariosActivosCount = usuarios.filter((u) => u.activo !== false).length;
  const limiteAlcanzado =
    maxUsuarios !== null && usuariosActivosCount >= Number(maxUsuarios);

  const showStatus = (text, type = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage({ text: '', type: '' }), 4500);
  };

  const cargarDatos = useCallback(async () => {
    try {
      setLoading(true);
      const [listaUsuarios, listaSucursales] = await Promise.all([
        usuarioService.getUsuariosEmpresa(),
        productService.getSucursales(),
      ]);
      setUsuarios(listaUsuarios);
      setSucursales(listaSucursales);
    } catch (error) {
      console.error('Error al cargar usuarios:', error);
      showStatus(error.message || 'Error al cargar usuarios', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  const abrirFormNuevo = () => {
    if (limiteAlcanzado) {
      showStatus(
        `Tu Plan ${planActual.nombre} permite hasta ${maxUsuarios} usuarios activos. Actualizá tu plan para agregar más cuentas.`,
        'error'
      );
      return;
    }
    setUsuarioEditando(null);
    setFormData({
      ...FORM_INICIAL,
      sucursalId: userProfile?.sucursal_id || sucursales[0]?.id || null,
    });
    setIsFormVisible(true);
  };

  const abrirFormEditar = (usuario) => {
    setUsuarioEditando(usuario);
    setFormData({
      nombre: usuario.nombre || '',
      email: usuario.email || '',
      password: '',
      rolId: resolveRoleId(usuario),
      sucursalId: usuario.sucursal_id || null,
    });
    setIsFormVisible(true);
  };

  const cerrarForm = () => {
    setIsFormVisible(false);
    setUsuarioEditando(null);
    setFormData(FORM_INICIAL);
  };

  const handleGuardar = async () => {
    try {
      setSavingForm(true);
      if (usuarioEditando) {
        await usuarioService.actualizarUsuario(usuarioEditando.id, {
          nombre: formData.nombre,
          rolId: formData.rolId,
          sucursalId: formData.sucursalId,
          password: formData.password,
        });
        showStatus('Cuenta actualizada correctamente', 'success');
      } else {
        await usuarioService.crearUsuario({
          nombre: formData.nombre,
          email: formData.email,
          password: formData.password,
          rolId: formData.rolId,
          sucursalId: formData.sucursalId,
        });
        showStatus('Usuario creado y listo para iniciar sesión', 'success');
      }
      cerrarForm();
      await cargarDatos();
    } catch (error) {
      showStatus(error.message || 'No se pudo guardar el usuario', 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const handleConfirmarEliminar = async () => {
    if (!usuarioAEliminar) return;
    if (usuarioAEliminar.id === userProfile?.id) {
      showStatus('No podés eliminar tu propia cuenta', 'error');
      setUsuarioAEliminar(null);
      return;
    }

    try {
      setEliminandoId(usuarioAEliminar.id);
      await usuarioService.eliminarUsuario(usuarioAEliminar.id);
      setUsuarios((prev) => prev.filter((u) => u.id !== usuarioAEliminar.id));
      setUsuarioAEliminar(null);
      showStatus('Usuario eliminado correctamente', 'success');
    } catch (error) {
      showStatus(error.message || 'Error al eliminar el usuario', 'error');
    } finally {
      setEliminandoId(null);
    }
  };

  const getRolColor = (entityOrRole) => {
    const code = getRoleCode(entityOrRole);
    return ROL_COLORES[code] || { bg: POS_COLORS.surface, text: POS_COLORS.muted };
  };

  const renderUsuario = ({ item }) => {
    const rolColor = getRolColor(item);
    const estaActivo = item.activo !== false;
    const esMiCuenta = item.id === userProfile?.id;
    const sucursalNombre =
      item.sucursales?.nombre ||
      sucursales.find((s) => s.id === item.sucursal_id)?.nombre ||
      'Todas / Global';

    return (
      <View style={[styles.userCard, !estaActivo && styles.userCardInactive]}>
        <View
          style={[
            styles.avatarCircle,
            !estaActivo && styles.avatarCircleInactive,
          ]}
        >
          <Text style={styles.avatarText}>
            {item.nombre?.charAt(0).toUpperCase() || '?'}
          </Text>
        </View>

        <View style={styles.userInfo}>
          <View style={styles.nameRow}>
            <Text style={styles.userName} numberOfLines={1}>
              {item.nombre || 'Sin nombre'}
            </Text>
            {esMiCuenta ? (
              <View style={styles.selfBadge}>
                <Text style={styles.selfBadgeText}>TÚ</Text>
              </View>
            ) : null}
            {!estaActivo ? (
              <View style={styles.inactiveBadge}>
                <Text style={styles.inactiveBadgeText}>SUSPENDIDO</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.userEmail} numberOfLines={1}>
            {item.email || 'Sin correo'}
          </Text>

          <View style={styles.metaRow}>
            <View style={[styles.rolBadge, { backgroundColor: rolColor.bg }]}>
              <Text style={[styles.rolBadgeText, { color: rolColor.text }]}>
                {getRoleLabel(item).toUpperCase()}
              </Text>
            </View>
            <View style={styles.sucursalBadge}>
              <Text style={styles.sucursalBadgeText} numberOfLines={1}>
                {sucursalNombre}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.userActions}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionEdit]}
            onPress={() => abrirFormEditar(item)}
            disabled={eliminandoId === item.id}
          >
            <Text style={styles.actionEditText}>Editar</Text>
          </TouchableOpacity>
          {!esMiCuenta && (
            <TouchableOpacity
              style={[
                styles.actionBtn,
                styles.actionSuspend,
                eliminandoId === item.id && { opacity: 0.7 },
              ]}
              onPress={() => setUsuarioAEliminar(item)}
              disabled={eliminandoId !== null}
            >
              {eliminandoId === item.id ? (
                <ActivityIndicator size="small" color="#BE123C" />
              ) : (
                <Text style={styles.actionSuspendText}>Eliminar</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={PRODUCT_CONFIG.branding.primaryDark}
      />

      {/* HEADER */}
      <View style={styles.header}>
        <View style={{ flex: 1, marginRight: SPACING.sm }}>
          <Text style={styles.headerTitle}>Usuarios y Accesos</Text>
          <Text style={styles.headerSubtitle}>
            Cuentas de inicio de sesión · Plan {planActual.nombre}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={[styles.btnAgregar, limiteAlcanzado && styles.btnAgregarDisabled]}
            onPress={abrirFormNuevo}
          >
            <Text style={styles.btnAgregarText}>+ Nuevo Usuario</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnCerrar} onPress={onClose}>
            <Text style={styles.btnCerrarText}>✕</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* CUOTA DE PLAN */}
      <View style={styles.planQuotaBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.planQuotaTitle}>
            Usuarios activos: {usuariosActivosCount}
            {maxUsuarios !== null ? ` / ${maxUsuarios}` : ' (Ilimitados)'}
          </Text>
          <Text style={styles.planQuotaSub}>
            {limiteAlcanzado
              ? `Alcanzaste el límite de tu Plan ${planActual.nombre}. Actualizá a Intermedio o Full para usuarios ilimitados.`
              : `Cada empleado inicia sesión con su correo y accede únicamente a las pantallas de su rol.`}
          </Text>
        </View>
        <View style={styles.planPill}>
          <Text style={styles.planPillText}>PLAN {planActual.nombre.toUpperCase()}</Text>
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

      {/* LISTA */}
      {loading ? (
        <PremiumLoader
          message="Cargando usuarios"
          detail="Sincronizando cuentas de acceso de la empresa"
        />
      ) : usuarios.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>Sin usuarios registrados</Text>
          <Text style={styles.emptySubtitle}>
            Creá cuentas para tus cajeros, cocineros y repartidores con "+ Nuevo Usuario".
          </Text>
        </View>
      ) : (
        <FlatList
          data={usuarios}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderUsuario}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* MODAL CREAR / EDITAR USUARIO */}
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
            <View style={styles.formModalHeader}>
              <Text style={styles.formModalTitle}>
                {usuarioEditando ? 'Editar Cuenta de Acceso' : 'Nueva Cuenta de Acceso'}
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
            >
              <Text style={styles.fieldLabel}>Nombre completo *</Text>
              <TextInput
                style={styles.fieldInput}
                placeholder="Ej. Carlos Gómez"
                placeholderTextColor={POS_COLORS.muted}
                value={formData.nombre}
                onChangeText={(v) => setFormData((p) => ({ ...p, nombre: v }))}
                autoCapitalize="words"
              />

              <Text style={styles.fieldLabel}>Correo electrónico *</Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  usuarioEditando && styles.fieldInputDisabled,
                ]}
                placeholder="Ej. caja1@milocal.com"
                placeholderTextColor={POS_COLORS.muted}
                value={formData.email}
                onChangeText={(v) => setFormData((p) => ({ ...p, email: v }))}
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!usuarioEditando}
              />

              <Text style={styles.fieldLabel}>
                {usuarioEditando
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

              <Text style={styles.fieldLabel}>Rol de acceso *</Text>
              <View style={styles.rolSelector}>
                {rolesPermitidos.map((r) => {
                  const isSelected = Number(formData.rolId) === Number(r.id);
                  const color = getRolColor(r.id);
                  return (
                    <TouchableOpacity
                      key={r.id}
                      style={[
                        styles.rolOption,
                        isSelected && {
                          backgroundColor: color.bg,
                          borderColor: color.text,
                        },
                      ]}
                      onPress={() => setFormData((p) => ({ ...p, rolId: r.id }))}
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

              <Text style={styles.fieldLabel}>Sucursal asignada</Text>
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
                    Global / Todas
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
                        formData.sucursalId === s.id &&
                          styles.sucursalOptionTextSelected,
                      ]}
                    >
                      {s.nombre}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </ScrollView>

            <View style={styles.formFooter}>
              <TouchableOpacity
                style={[styles.btnGuardar, savingForm && styles.btnGuardarDisabled]}
                onPress={handleGuardar}
                disabled={savingForm}
              >
                {savingForm ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnGuardarText}>
                    {usuarioEditando ? 'Guardar Cambios' : 'Crear Cuenta de Acceso'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL CONFIRMAR ELIMINACIÓN DE USUARIO */}
      <Modal
        visible={usuarioAEliminar !== null}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          if (!eliminandoId) setUsuarioAEliminar(null);
        }}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmBox}>
            <Text style={styles.confirmTitle}>¿Eliminar usuario?</Text>
            <Text style={styles.confirmNombre}>
              {usuarioAEliminar?.nombre || usuarioAEliminar?.email}
            </Text>
            <Text style={styles.confirmText}>
              Se eliminará permanentemente esta cuenta de acceso del sistema y ya no
              podrá iniciar sesión. Los pedidos y facturas históricos se conservarán.
            </Text>
            <View style={styles.confirmButtons}>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnCancel]}
                disabled={eliminandoId !== null}
                onPress={() => setUsuarioAEliminar(null)}
              >
                <Text style={styles.confirmBtnCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.confirmBtn,
                  styles.confirmBtnDelete,
                  eliminandoId !== null && { opacity: 0.75 },
                ]}
                disabled={eliminandoId !== null}
                onPress={handleConfirmarEliminar}
              >
                {eliminandoId !== null ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmBtnDeleteText}>Sí, Eliminar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  btnAgregarDisabled: {
    opacity: 0.55,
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
  planQuotaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: POS_COLORS.surfaceStrong,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: POS_COLORS.line,
  },
  planQuotaTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: POS_COLORS.ink,
  },
  planQuotaSub: {
    fontSize: 12,
    color: POS_COLORS.muted,
    marginTop: 2,
  },
  planPill: {
    backgroundColor: POS_COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#C7DDCE',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  planPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
    letterSpacing: 0.4,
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
  listContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xl * 2,
  },
  userCard: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 14,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  userCardInactive: {
    opacity: 0.65,
  },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: POS_COLORS.primaryDark,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  avatarCircleInactive: {
    backgroundColor: POS_COLORS.muted,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
  },
  userInfo: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  userName: {
    fontSize: 15,
    fontWeight: '800',
    color: POS_COLORS.ink,
  },
  selfBadge: {
    backgroundColor: POS_COLORS.primarySoft,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
  },
  selfBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
  inactiveBadge: {
    backgroundColor: '#FFF1F2',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
  },
  inactiveBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#BE123C',
  },
  userEmail: {
    fontSize: 12,
    color: POS_COLORS.muted,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  rolBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  rolBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  sucursalBadge: {
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  sucursalBadgeText: {
    fontSize: 11,
    color: POS_COLORS.muted,
    fontWeight: '700',
  },
  userActions: {
    flexDirection: 'column',
    gap: 6,
    marginLeft: SPACING.sm,
  },
  actionBtn: {
    minWidth: 78,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  actionEdit: {
    backgroundColor: POS_COLORS.primarySoft,
    borderColor: '#C7DDCE',
  },
  actionEditText: {
    fontSize: 12,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
  actionSuspend: {
    backgroundColor: '#FFF1F2',
    borderColor: '#F2C4C8',
  },
  actionSuspendText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#BE123C',
  },
  actionReactivate: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  actionReactivateText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#047857',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: POS_COLORS.ink,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: POS_COLORS.muted,
    textAlign: 'center',
  },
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
  },
  formModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: POS_COLORS.line,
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
  },
  confirmTitle: {
    ...TYPOGRAPHY.h2,
    fontSize: 19,
    fontWeight: '800',
    color: POS_COLORS.ink,
    marginBottom: 4,
    textAlign: 'center',
  },
  confirmNombre: {
    fontSize: 15,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
  confirmText: {
    fontSize: 13,
    color: POS_COLORS.muted,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: SPACING.lg,
  },
  confirmButtons: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  confirmBtn: {
    flex: 1,
    height: 44,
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
    fontSize: 13,
  },
  confirmBtnDelete: {
    backgroundColor: '#DC2626',
  },
  confirmBtnDeleteText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
});
