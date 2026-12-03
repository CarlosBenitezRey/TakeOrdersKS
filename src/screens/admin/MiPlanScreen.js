import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Platform,
  StatusBar,
  Linking,
  useWindowDimensions,
} from 'react-native';
import usuarioService from '../../services/UsuarioService';
import {
  PLANES_CATALOG,
  resolvePlan,
} from '../../config/plans';
import { PRODUCT_CONFIG } from '../../config/productConfig';
import { getRoleCode, getRoleLabel } from '../../config/roles';
import { formatDateDDMMYYYY } from '../../utils/dateFormat';
import {
  POS_COLORS,
  SPACING,
  BORDER_RADIUS,
  TYPOGRAPHY,
} from '../../theme/theme';
import PremiumLoader from '../../components/PremiumLoader';
import InteractiveCard from '../../components/InteractiveCard';

const WHATSAPP_MANAGEO = '595986931576';

const ROL_COLORES = {
  cajero: { bg: POS_COLORS.primarySoft, text: POS_COLORS.primaryDark },
  cocinero: { bg: '#FFF8E8', text: '#A66A16' },
  delivery: { bg: '#E0F2FE', text: '#0369A1' },
  mozo: { bg: '#F0F9FF', text: '#0369A1' },
  supervisor: { bg: '#EEF2FF', text: '#4338CA' },
  admin: { bg: '#ECFDF5', text: '#047857' },
  superadmin: { bg: 'rgba(92, 139, 248, 0.15)', text: '#3B6FD8' },
};

const formatPrice = (value) => Number(value || 0).toLocaleString('es-AR');

const PLAN_FEATURES = [
  { key: 'modulo_pos', label: 'Punto de Venta (POS) y Caja' },
  { key: 'modulo_cocina', label: 'Pantalla de Cocina (KDS)' },
  { key: 'modulo_facturacion', label: 'Facturación y SIFEN' },
  { key: 'modulo_cms', label: 'Gestión de Menú y Productos' },
  { key: 'modulo_delivery', label: 'Módulo de Delivery' },
  { key: 'modulo_personal', label: 'Personal y Accesos' },
  { key: 'modulo_multi_sucursal', label: 'Multi-sucursal' },
  { key: 'modulo_pagos', label: 'Salarios, Proveedores y Gastos' },
  { key: 'modulo_balance_avanzado', label: 'Balance y Reportes Avanzados' },
];

export default function MiPlanScreen({ userProfile, onClose }) {
  const { width: windowWidth } = useWindowDimensions();
  const isWide = windowWidth >= 860;

  const [usuarios, setUsuarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const empresa = userProfile?.empresa || userProfile?.empresas || {};
  const planActual = resolvePlan(userProfile);
  const [selectedPlanId, setSelectedPlanId] = useState(planActual.id);
  const nombreLocal = empresa?.nombre_fantasia || PRODUCT_CONFIG.name;
  const estadoSuscripcion = (empresa?.estado_suscripcion || 'activo').toLowerCase();

  useEffect(() => {
    cargarUsuarios();
  }, []);

  const cargarUsuarios = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const lista = await usuarioService.getUsuariosEmpresa();
      setUsuarios(lista || []);
    } catch (error) {
      console.error('Error al cargar usuarios en MiPlanScreen:', error);
      setErrorMsg(error?.message || 'No se pudo cargar la lista de usuarios');
    } finally {
      setLoading(false);
    }
  };

  const abrirWhatsAppCambioPlan = (planDestino = null) => {
    const mensaje = planDestino
      ? `Hola Manageo! Soy de ${nombreLocal} (Plan actual: ${planActual.nombre}) y quiero consultar para cambiar al Plan ${planDestino.nombre}.`
      : `Hola Manageo! Soy de ${nombreLocal} (Plan actual: ${planActual.nombre}) y quiero consultar para cambiar mi plan.`;

    const url = `https://wa.me/${WHATSAPP_MANAGEO}?text=${encodeURIComponent(mensaje)}`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    Linking.openURL(url).catch((err) => {
      console.warn('No se pudo abrir WhatsApp:', err);
    });
  };

  const usuariosActivos = usuarios.filter((u) => u.activo !== false).length;
  const maxUsuarios = planActual?.max_usuarios ?? null;
  const usuariosRestantes =
    maxUsuarios != null ? Math.max(0, Number(maxUsuarios) - usuariosActivos) : null;
  const porcentajeUso =
    maxUsuarios != null && Number(maxUsuarios) > 0
      ? Math.min(100, Math.round((usuariosActivos / Number(maxUsuarios)) * 100))
      : 0;

  const estadoLabel =
    estadoSuscripcion === 'trial'
      ? 'Período de prueba'
      : estadoSuscripcion === 'activo'
        ? 'Suscripción activa'
        : 'Suscripción pendiente';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={PRODUCT_CONFIG.branding.primaryDark}
      />

      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Mi Plan y Accesos</Text>
          <Text style={styles.headerSubtitle}>
            {nombreLocal} · Plan {planActual.nombre}
          </Text>
        </View>
        <TouchableOpacity style={styles.btnCerrar} onPress={onClose}>
          <Text style={styles.btnCerrarText}>✕</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── TARJETA HERO: PLAN ACTUAL (ESTILO MI PLAN) ─────────────────── */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroPlanBadge}>
              <Text style={styles.heroPlanBadgeText}>PLAN ACTUAL</Text>
            </View>
            <View
              style={[
                styles.estadoBadge,
                estadoSuscripcion === 'activo' || estadoSuscripcion === 'trial'
                  ? styles.estadoBadgeActivo
                  : styles.estadoBadgeAlerta,
              ]}
            >
              <Text
                style={[
                  styles.estadoBadgeText,
                  estadoSuscripcion === 'activo' || estadoSuscripcion === 'trial'
                    ? styles.estadoBadgeTextActivo
                    : styles.estadoBadgeTextAlerta,
                ]}
              >
                {estadoLabel}
              </Text>
            </View>
          </View>

          <View style={styles.heroLeft}>
            <Text style={styles.heroPlanName}>Plan {planActual.nombre}</Text>
            <Text style={styles.heroPrice}>
              Gs. {formatPrice(planActual.precio_mensual_gs)}{' '}
              <Text style={styles.heroPriceUnit}>/ mes</Text>
            </Text>
            <Text style={styles.heroMeta}>
              Hasta {planActual.max_sucursales || 1}{' '}
              {Number(planActual.max_sucursales || 1) === 1 ? 'sucursal' : 'sucursales'}
              {empresa?.fecha_vencimiento
                ? ` · Renovación: ${formatDateDDMMYYYY(empresa.fecha_vencimiento)}`
                : ''}
            </Text>
          </View>

          {/* Barra de uso de usuarios */}
          <View style={styles.usageBox}>
            <View style={styles.usageHeader}>
              <Text style={styles.usageTitle}>Cupo de usuarios</Text>
              <Text style={styles.usageCount}>
                {maxUsuarios != null
                  ? `${usuariosActivos} de ${maxUsuarios} en uso`
                  : `${usuariosActivos} activo${usuariosActivos !== 1 ? 's' : ''} · Ilimitados`}
              </Text>
            </View>

            {maxUsuarios != null ? (
              <>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${porcentajeUso}%` },
                      usuariosRestantes === 0 && styles.progressFillFull,
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.usageHint,
                    usuariosRestantes === 0 && styles.usageHintFull,
                  ]}
                >
                  {usuariosRestantes === 0
                    ? 'Alcanzaste el límite de usuarios de tu plan actual.'
                    : `Te queda${usuariosRestantes === 1 ? '' : 'n'} ${usuariosRestantes} usuario${usuariosRestantes === 1 ? '' : 's'
                    } disponible${usuariosRestantes === 1 ? '' : 's'}.`}
                </Text>
              </>
            ) : (
              <Text style={styles.usageHint}>
                Tu plan incluye usuarios ilimitados para todo tu equipo.
              </Text>
            )}
          </View>
        </View>

        {/* ── SECCIÓN 2: USUARIOS DEL SISTEMA (SOLO LECTURA) ────────────── */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Usuarios con acceso al sistema</Text>
              <Text style={styles.sectionSubtitle}>
                Consulta de solo lectura. Para crear, pausar o editar accesos, hacelo desde Personal y Accesos.
              </Text>
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>
                {usuarios.length} cuenta{usuarios.length !== 1 ? 's' : ''}
              </Text>
            </View>
          </View>

          {loading ? (
            <View style={styles.loaderWrap}>
              <PremiumLoader
                message="Cargando cuentas"
                detail="Consultando usuarios activos de la empresa"
              />
            </View>
          ) : errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : usuarios.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>
                No hay usuarios registrados en esta empresa.
              </Text>
            </View>
          ) : (
            <View style={styles.usersListCard}>
              {usuarios.map((u, idx) => {
                const codigoRol = getRoleCode(u);
                const rolColor = ROL_COLORES[codigoRol] || {
                  bg: POS_COLORS.surface,
                  text: POS_COLORS.muted,
                };
                const estaActivo = u.activo !== false;
                const sucursalNombre = u.sucursales?.nombre || 'Global / Central';

                return (
                  <View
                    key={String(u.id)}
                    style={[
                      styles.userRow,
                      idx < usuarios.length - 1 && styles.userRowBorder,
                    ]}
                  >
                    <View
                      style={[
                        styles.userAvatar,
                        !estaActivo && styles.userAvatarPaused,
                      ]}
                    >
                      <Text style={styles.userAvatarText}>
                        {(u.nombre || u.email || '?').charAt(0).toUpperCase()}
                      </Text>
                    </View>

                    <View style={styles.userInfo}>
                      <View style={styles.userTitleRow}>
                        <Text style={styles.userName} numberOfLines={1}>
                          {u.nombre || 'Sin nombre'}
                        </Text>
                        <View
                          style={[
                            styles.rolBadge,
                            { backgroundColor: rolColor.bg },
                          ]}
                        >
                          <Text
                            style={[styles.rolBadgeText, { color: rolColor.text }]}
                          >
                            {getRoleLabel(u).toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.userMeta} numberOfLines={1}>
                        {u.email || 'Sin correo'} · {sucursalNombre}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.statusChip,
                        estaActivo
                          ? styles.statusChipActive
                          : styles.statusChipPaused,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusChipText,
                          estaActivo
                            ? styles.statusChipTextActive
                            : styles.statusChipTextPaused,
                        ]}
                      >
                        {estaActivo ? 'Activo' : 'Pausado'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* ── SECCIÓN 3: COMPARATIVA DE PLANES ──────────────────────────── */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Planes disponibles</Text>
              <Text style={styles.sectionSubtitle}>
                Verificá nuestros planes disponibles para vos.
              </Text>
            </View>
          </View>

          <View style={[styles.plansGrid, isWide && styles.plansGridWide]}>
            {PLANES_CATALOG.map((plan) => {
              const esActual = Number(plan.id) === Number(planActual.id);
              const estaSeleccionado = Number(plan.id) === Number(selectedPlanId);
              return (
                <InteractiveCard
                  key={plan.id}
                  selected={estaSeleccionado}
                  onPress={() => setSelectedPlanId(plan.id)}
                  hoverScale={1.022}
                  selectedScale={1.015}
                  liftY={-4}
                  style={[
                    styles.planCard,
                    isWide && styles.planCardWide,
                    esActual && styles.planCardCurrent,
                  ]}
                  hoverStyle={styles.planCardHover}
                  selectedStyle={styles.planCardSelected}
                >
                  <View style={styles.planCardTop}>
                    <Text style={styles.planCardName}>Plan {plan.nombre}</Text>
                    {esActual ? (
                      <View style={styles.currentTag}>
                        <Text style={styles.currentTagText}>Tu plan</Text>
                      </View>
                    ) : null}
                  </View>

                  <Text style={styles.planCardPrice}>
                    Gs. {formatPrice(plan.precio_mensual_gs)}
                    <Text style={styles.planCardPriceUnit}> / mes</Text>
                  </Text>

                  <Text style={styles.planCardLimits}>
                    {plan.max_usuarios != null
                      ? `Hasta ${plan.max_usuarios} usuarios`
                      : 'Usuarios ilimitados'}{' '}
                    ·{' '}
                    {plan.max_sucursales === 1
                      ? '1 sucursal'
                      : `Hasta ${plan.max_sucursales} sucursales`}
                  </Text>

                  <View style={styles.planFeaturesList}>
                    {PLAN_FEATURES.map((feat) => {
                      const incluido = Boolean(plan[feat.key]);
                      return (
                        <View key={feat.key} style={styles.planFeatureRow}>
                          <Text
                            style={[
                              styles.planFeatureMark,
                              incluido
                                ? styles.planFeatureMarkOn
                                : styles.planFeatureMarkOff,
                            ]}
                          >
                            {incluido ? '✓' : '—'}
                          </Text>
                          <Text
                            style={[
                              styles.planFeatureLabel,
                              !incluido && styles.planFeatureLabelOff,
                            ]}
                          >
                            {feat.label}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  {esActual ? (
                    <View style={styles.planCardCurrentFooter}>
                      <Text style={styles.planCardCurrentFooterText}>
                        Plan activo actualmente
                      </Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.planCardBtn}
                      onPress={() => abrirWhatsAppCambioPlan(plan)}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.planCardBtnText}>
                        Cambiar a {plan.nombre}
                      </Text>
                    </TouchableOpacity>
                  )}
                </InteractiveCard>
              );
            })}
          </View>
        </View>
      </ScrollView>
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xl * 2,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },

  // Hero Card (Mi Plan)
  heroCard: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 18,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: '#C7DDCE',
    marginBottom: SPACING.lg,
    shadowColor: '#17221B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
    gap: 8,
    flexWrap: 'wrap',
  },
  heroPlanBadge: {
    backgroundColor: POS_COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#C7DDCE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroPlanBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
    letterSpacing: 0.6,
  },
  estadoBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  estadoBadgeActivo: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  estadoBadgeAlerta: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  estadoBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  estadoBadgeTextActivo: {
    color: '#047857',
  },
  estadoBadgeTextAlerta: {
    color: '#B45309',
  },
  heroLeft: {
    width: '100%',
  },
  heroPlanName: {
    fontSize: 26,
    fontWeight: '800',
    color: POS_COLORS.ink,
    letterSpacing: -0.5,
  },
  heroPrice: {
    fontSize: 20,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
    marginTop: 4,
  },
  heroPriceUnit: {
    fontSize: 13,
    fontWeight: '600',
    color: POS_COLORS.muted,
  },
  heroMeta: {
    fontSize: 13,
    color: POS_COLORS.muted,
    marginTop: 6,
    fontWeight: '600',
  },

  // Cupo de usuarios
  usageBox: {
    marginTop: SPACING.lg,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: POS_COLORS.line,
  },
  usageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  usageTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: POS_COLORS.ink,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  usageCount: {
    fontSize: 13,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#E5ECE7',
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: POS_COLORS.primary,
  },
  progressFillFull: {
    backgroundColor: '#D97706',
  },
  usageHint: {
    fontSize: 13,
    color: POS_COLORS.muted,
    fontWeight: '600',
  },
  usageHintFull: {
    color: '#B45309',
  },

  // Secciones
  sectionBlock: {
    marginBottom: SPACING.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.sm,
    gap: 12,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h3,
    fontSize: 17,
    fontWeight: '800',
    color: POS_COLORS.ink,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: POS_COLORS.muted,
    marginTop: 2,
    lineHeight: 17,
  },
  countPill: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },

  // Lista solo lectura de usuarios
  loaderWrap: {
    paddingVertical: SPACING.lg,
  },
  errorBox: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#F2C4C8',
    borderRadius: 12,
    padding: SPACING.md,
  },
  errorText: {
    color: '#BE123C',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 14,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    alignItems: 'center',
  },
  emptyCardText: {
    fontSize: 13,
    color: POS_COLORS.muted,
    fontWeight: '600',
  },
  usersListCard: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    overflow: 'hidden',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    gap: 12,
  },
  userRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: POS_COLORS.line,
  },
  userAvatar: {
    width: 38,
    height: 38,
    borderRadius: BORDER_RADIUS.round,
    backgroundColor: POS_COLORS.primaryDark,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userAvatarPaused: {
    backgroundColor: '#94A3B8',
  },
  userAvatarText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  userInfo: {
    flex: 1,
  },
  userTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  userName: {
    fontSize: 14,
    fontWeight: '800',
    color: POS_COLORS.ink,
  },
  rolBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  rolBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  userMeta: {
    fontSize: 12,
    color: POS_COLORS.muted,
    marginTop: 2,
  },
  statusChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusChipActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  statusChipPaused: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  statusChipTextActive: {
    color: '#047857',
  },
  statusChipTextPaused: {
    color: '#B45309',
  },

  // Comparativa de planes
  plansGrid: {
    gap: SPACING.md,
  },
  plansGridWide: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  planCard: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 16,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  planCardWide: {
    flex: 1,
  },
  planCardCurrent: {
    borderColor: POS_COLORS.primary,
    borderWidth: 2,
  },
  planCardHover: {
    borderColor: POS_COLORS.primary,
  },
  planCardSelected: {
    borderColor: POS_COLORS.primaryDark,
    borderWidth: 2,
  },
  planCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  planCardName: {
    fontSize: 17,
    fontWeight: '800',
    color: POS_COLORS.ink,
  },
  currentTag: {
    backgroundColor: POS_COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  currentTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
  planCardPrice: {
    fontSize: 20,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
  planCardPriceUnit: {
    fontSize: 12,
    fontWeight: '600',
    color: POS_COLORS.muted,
  },
  planCardLimits: {
    fontSize: 12,
    fontWeight: '700',
    color: POS_COLORS.muted,
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  planFeaturesList: {
    gap: 6,
    flex: 1,
    marginBottom: SPACING.md,
  },
  planFeatureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  planFeatureMark: {
    fontSize: 12,
    fontWeight: '800',
    width: 14,
    textAlign: 'center',
  },
  planFeatureMarkOn: {
    color: POS_COLORS.primaryDark,
  },
  planFeatureMarkOff: {
    color: '#CBD5E1',
  },
  planFeatureLabel: {
    fontSize: 12,
    color: POS_COLORS.ink,
    fontWeight: '600',
    flex: 1,
  },
  planFeatureLabelOff: {
    color: '#94A3B8',
  },
  planCardCurrentFooter: {
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: POS_COLORS.primarySoft,
    alignItems: 'center',
  },
  planCardCurrentFooterText: {
    fontSize: 12,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
  planCardBtn: {
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.primary,
    alignItems: 'center',
  },
  planCardBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
});
