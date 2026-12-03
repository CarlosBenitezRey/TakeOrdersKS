import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import productService from '../services/ProductService';
import orderService from '../services/OrderService';
import {
  todayDDMMYYYY,
  maskDateInputDDMMYYYY,
  parseDDMMYYYYWithTime,
} from '../utils/dateFormat';
import { POS_COLORS, SPACING, TYPOGRAPHY } from '../theme/theme';

const MODALIDADES = [
  { id: 'local', label: 'Local' },
  { id: 'retiro', label: 'Para retirar' },
  { id: 'delivery', label: 'Delivery' },
];

const METODOS_PAGO = [
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'tarjeta', label: 'Tarjeta' },
  { id: 'transferencia', label: 'Transferencia' },
  { id: 'qr', label: 'QR' },
];

const formatPrice = (value) => Number(value || 0).toLocaleString('es-AR');

const getFechaDiasAtras = (dias) => todayDDMMYYYY(dias);

const maskTimeInputHHMM = (raw = '') => {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
};

export default function OperacionAnteriorModal({
  visible,
  userProfile,
  onClose,
  onSuccess,
}) {
  const [loadingCatalogo, setLoadingCatalogo] = useState(false);
  const [sucursales, setSucursales] = useState([]);
  const [productos, setProductos] = useState([]);

  const [fecha, setFecha] = useState(() => getFechaDiasAtras(1));
  const [hora, setHora] = useState('20:00');
  const [sucursalId, setSucursalId] = useState(userProfile?.sucursal_id || null);
  const [tipoPedido, setTipoPedido] = useState('local');
  const [metodoPago, setMetodoPago] = useState('efectivo');
  const [cliente, setCliente] = useState('');
  const [notas, setNotas] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [cantidades, setCantidades] = useState({}); // { [productoId]: number }

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!visible) return;
    resetForm();
    cargarCatalogo();
  }, [visible]);

  const resetForm = () => {
    setFecha(getFechaDiasAtras(1));
    setHora('20:00');
    setSucursalId(userProfile?.sucursal_id || null);
    setTipoPedido('local');
    setMetodoPago('efectivo');
    setCliente('');
    setNotas('');
    setBusqueda('');
    setCantidades({});
    setErrorMsg('');
  };

  const cargarCatalogo = async () => {
    try {
      setLoadingCatalogo(true);
      const { sucursales: listaSuc, productos: listaProd } =
        await productService.cargarCatalogo();
      const sucs = Array.isArray(listaSuc) ? listaSuc : [];
      const prods = Array.isArray(listaProd) ? listaProd : [];
      setSucursales(sucs);
      setProductos(prods);

      // Si el usuario tiene sucursal fija usarla; si no, preseleccionar la primera disponible
      if (userProfile?.sucursal_id) {
        setSucursalId(userProfile.sucursal_id);
      } else if (sucs.length >= 1) {
        setSucursalId(sucs[0].id);
      }
    } catch (error) {
      console.error('Error cargando catálogo en OperacionAnteriorModal:', error);
      setErrorMsg('No se pudieron cargar sucursales y productos.');
    } finally {
      setLoadingCatalogo(false);
    }
  };

  const cambiarCantidad = (productoId, delta) => {
    setCantidades((prev) => {
      const actual = Number(prev[productoId] || 0);
      const siguiente = Math.max(0, actual + delta);
      if (siguiente === 0) {
        const next = { ...prev };
        delete next[productoId];
        return next;
      }
      return { ...prev, [productoId]: siguiente };
    });
  };

  const productosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return productos;
    return productos.filter((p) =>
      String(p.nombre || '').toLowerCase().includes(q)
    );
  }, [productos, busqueda]);

  const itemsSeleccionados = useMemo(() => {
    return productos
      .filter((p) => Number(cantidades[p.id] || 0) > 0)
      .map((p) => ({
        producto: p,
        cantidad: Number(cantidades[p.id]),
      }));
  }, [productos, cantidades]);

  const totalCalculado = useMemo(() => {
    return itemsSeleccionados.reduce(
      (sum, item) => sum + Number(item.producto.precio || 0) * item.cantidad,
      0
    );
  }, [itemsSeleccionados]);

  const sucursalFija = Boolean(userProfile?.sucursal_id);
  const sucursalActualObj = sucursales.find((s) => s.id === sucursalId);

  const handleGuardar = async () => {
    setErrorMsg('');

    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(fecha.trim())) {
      setErrorMsg('Ingresá la fecha en formato dd/mm/aaaa (ej. 01/12/2026)');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(hora.trim())) {
      setErrorMsg('Ingresá la hora en formato HH:MM (ej. 20:30)');
      return;
    }
    if (sucursales.length > 0 && !sucursalId) {
      setErrorMsg('Seleccioná una sucursal válida');
      return;
    }
    if (itemsSeleccionados.length === 0) {
      setErrorMsg('Agregá al menos un producto del menú');
      return;
    }

    const fechaLocal = parseDDMMYYYYWithTime(fecha.trim(), hora.trim());
    if (!fechaLocal) {
      setErrorMsg('La fecha u hora ingresada no es válida');
      return;
    }

    try {
      setSaving(true);
      await orderService.crearPedidoRetroactivo(itemsSeleccionados, {
        fechaIso: fechaLocal.toISOString(),
        tipoPedido,
        metodoPago,
        sucursalId,
        usuarioId: userProfile?.id || null,
        cliente,
        notas,
      });
      if (onSuccess) onSuccess();
      if (onClose) onClose();
    } catch (error) {
      setErrorMsg(error?.message || 'No se pudo registrar la operación anterior');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalOverlay}
      >
        <View style={styles.formModal}>
          {/* Header */}
          <View style={styles.formModalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.formModalTitle}>Cargar operación anterior</Text>
              <Text style={styles.formModalSubtitle}>
                Se registra como entregada directo en el Balance (no pasa por Cocina ni Delivery)
              </Text>
            </View>
            <TouchableOpacity style={styles.formModalCloseBtn} onPress={onClose}>
              <Text style={styles.formModalClose}>✕</Text>
            </TouchableOpacity>
          </View>

          {errorMsg !== '' && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
          )}

          {loadingCatalogo ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color={POS_COLORS.primaryDark} />
              <Text style={styles.loadingText}>Cargando sucursales y menú...</Text>
            </View>
          ) : (
            <ScrollView
              style={styles.formScroll}
              contentContainerStyle={styles.formScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Fecha y hora */}
              <Text style={[styles.fieldLabel, { marginTop: 0 }]}>Fecha y hora de la operación *</Text>

              <View style={styles.twoColsRow}>
                <View style={styles.colHalf}>
                  <TextInput
                    style={styles.fieldInput}
                    placeholder="dd/mm/aaaa"
                    placeholderTextColor={POS_COLORS.muted}
                    value={fecha}
                    onChangeText={(v) => setFecha(maskDateInputDDMMYYYY(v))}
                    keyboardType="numeric"
                    maxLength={10}
                  />
                </View>
                <View style={styles.colHalf}>
                  <TextInput
                    style={styles.fieldInput}
                    placeholder="HH:MM"
                    placeholderTextColor={POS_COLORS.muted}
                    value={hora}
                    onChangeText={(v) => setHora(maskTimeInputHHMM(v))}
                    keyboardType="numeric"
                    maxLength={5}
                  />
                </View>
              </View>

              {/* Sucursal (siempre desde BD, nunca texto libre) */}
              <Text style={styles.fieldLabel}>Sucursal *</Text>
              {sucursales.length === 0 ? (
                <Text style={styles.helperMuted}>Sin sucursales configuradas</Text>
              ) : sucursalFija || sucursales.length === 1 ? (
                <View style={styles.fixedSucursalPill}>
                  <Text style={styles.fixedSucursalText}>
                    {sucursalActualObj?.nombre || sucursales[0]?.nombre}
                  </Text>
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsScrollRow}
                >
                  {sucursales.map((s) => {
                    const selected = sucursalId === s.id;
                    return (
                      <TouchableOpacity
                        key={s.id}
                        style={[
                          styles.chipOption,
                          selected && styles.chipOptionSelected,
                        ]}
                        onPress={() => setSucursalId(s.id)}
                      >
                        <Text
                          style={[
                            styles.chipOptionText,
                            selected && styles.chipOptionTextSelected,
                          ]}
                        >
                          {s.nombre}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {/* Modalidad */}
              <Text style={styles.fieldLabel}>Modalidad</Text>
              <View style={styles.chipsWrap}>
                {MODALIDADES.map((m) => {
                  const selected = tipoPedido === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[
                        styles.chipOption,
                        selected && styles.chipOptionSelected,
                      ]}
                      onPress={() => setTipoPedido(m.id)}
                    >
                      <Text
                        style={[
                          styles.chipOptionText,
                          selected && styles.chipOptionTextSelected,
                        ]}
                      >
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Método de pago */}
              <Text style={styles.fieldLabel}>Método de pago</Text>
              <View style={styles.chipsWrap}>
                {METODOS_PAGO.map((mp) => {
                  const selected = metodoPago === mp.id;
                  return (
                    <TouchableOpacity
                      key={mp.id}
                      style={[
                        styles.chipOption,
                        selected && styles.chipOptionSelected,
                      ]}
                      onPress={() => setMetodoPago(mp.id)}
                    >
                      <Text
                        style={[
                          styles.chipOptionText,
                          selected && styles.chipOptionTextSelected,
                        ]}
                      >
                        {mp.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Selector de productos */}
              <Text style={styles.fieldLabel}>
                Productos vendidos * ({itemsSeleccionados.length} seleccionado
                {itemsSeleccionados.length !== 1 ? 's' : ''})
              </Text>
              <TextInput
                style={[styles.fieldInput, { marginBottom: 10 }]}
                placeholder="Buscar producto del menú..."
                placeholderTextColor={POS_COLORS.muted}
                value={busqueda}
                onChangeText={setBusqueda}
              />

              <View style={styles.productsListBox}>
                {productosFiltrados.length === 0 ? (
                  <Text style={styles.emptyProductsText}>
                    No se encontraron productos
                  </Text>
                ) : (
                  productosFiltrados.map((prod, idx) => {
                    const qty = Number(cantidades[prod.id] || 0);
                    return (
                      <View
                        key={String(prod.id)}
                        style={[
                          styles.productRow,
                          idx < productosFiltrados.length - 1 && styles.productRowBorder,
                          qty > 0 && styles.productRowSelected,
                        ]}
                      >
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={styles.productName} numberOfLines={1}>
                            {prod.nombre}
                          </Text>
                          <Text style={styles.productPrice}>
                            Gs. {formatPrice(prod.precio)}
                          </Text>
                        </View>
                        <View style={styles.qtyControls}>
                          <TouchableOpacity
                            style={[styles.qtyBtn, qty === 0 && styles.qtyBtnDisabled]}
                            onPress={() => cambiarCantidad(prod.id, -1)}
                            disabled={qty === 0}
                          >
                            <Text style={styles.qtyBtnText}>−</Text>
                          </TouchableOpacity>
                          <Text style={styles.qtyValue}>{qty}</Text>
                          <TouchableOpacity
                            style={[styles.qtyBtn, styles.qtyBtnAdd]}
                            onPress={() => cambiarCantidad(prod.id, 1)}
                          >
                            <Text style={[styles.qtyBtnText, styles.qtyBtnAddText]}>+</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>

              {/* Cliente y observación opcionales */}
              <Text style={styles.fieldLabel}>Cliente (opcional)</Text>
              <TextInput
                style={styles.fieldInput}
                placeholder="Ej. Juan Pérez"
                placeholderTextColor={POS_COLORS.muted}
                value={cliente}
                onChangeText={setCliente}
              />

              <Text style={styles.fieldLabel}>Observación (opcional)</Text>
              <TextInput
                style={styles.fieldInput}
                placeholder="Ej. Pedido anotado en papel por corte de luz"
                placeholderTextColor={POS_COLORS.muted}
                value={notas}
                onChangeText={setNotas}
              />
            </ScrollView>
          )}

          {/* Footer */}
          <View style={styles.formFooter}>
            <TouchableOpacity
              style={[
                styles.btnGuardar,
                (saving || loadingCatalogo || itemsSeleccionados.length === 0) &&
                  styles.btnGuardarDisabled,
              ]}
              onPress={handleGuardar}
              disabled={saving || loadingCatalogo || itemsSeleccionados.length === 0}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.btnGuardarText}>
                  Registrar operación · Gs. {formatPrice(totalCalculado)}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
    gap: 12,
  },
  formModalTitle: {
    ...TYPOGRAPHY.h3,
    color: POS_COLORS.ink,
    fontWeight: '800',
  },
  formModalSubtitle: {
    fontSize: 12,
    color: POS_COLORS.muted,
    marginTop: 2,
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
  errorBanner: {
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.sm,
    padding: SPACING.sm,
    borderRadius: 10,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#F2C4C8',
  },
  errorBannerText: {
    color: '#BE123C',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  loadingBox: {
    padding: SPACING.xl * 1.5,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: POS_COLORS.muted,
    fontWeight: '600',
  },
  formScroll: {
    flex: 1,
  },
  formScrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.md,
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
    height: 44,
    backgroundColor: POS_COLORS.surface,
    borderColor: POS_COLORS.line,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: SPACING.md,
    color: POS_COLORS.ink,
    fontSize: 14,
  },
  twoColsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  colHalf: {
    flex: 1,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipsScrollRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chipOption: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  chipOptionSelected: {
    backgroundColor: POS_COLORS.primarySoft,
    borderColor: POS_COLORS.primary,
  },
  chipOptionText: {
    fontSize: 13,
    color: POS_COLORS.muted,
    fontWeight: '600',
  },
  chipOptionTextSelected: {
    color: POS_COLORS.primaryDark,
    fontWeight: '800',
  },
  fixedSucursalPill: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: POS_COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#C7DDCE',
  },
  fixedSucursalText: {
    fontSize: 13,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
  helperMuted: {
    fontSize: 13,
    color: POS_COLORS.muted,
  },
  productsListBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    backgroundColor: POS_COLORS.surface,
    overflow: 'hidden',
  },
  emptyProductsText: {
    padding: SPACING.md,
    textAlign: 'center',
    fontSize: 13,
    color: POS_COLORS.muted,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  productRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: POS_COLORS.line,
  },
  productRowSelected: {
    backgroundColor: POS_COLORS.primarySoft,
  },
  productName: {
    fontSize: 13,
    fontWeight: '700',
    color: POS_COLORS.ink,
  },
  productPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: POS_COLORS.primaryDark,
    marginTop: 1,
  },
  qtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: POS_COLORS.surfaceStrong,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyBtnDisabled: {
    opacity: 0.4,
  },
  qtyBtnAdd: {
    backgroundColor: POS_COLORS.primaryDark,
    borderColor: POS_COLORS.primaryDark,
  },
  qtyBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: POS_COLORS.ink,
    lineHeight: 18,
  },
  qtyBtnAddText: {
    color: '#FFFFFF',
  },
  qtyValue: {
    minWidth: 20,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: POS_COLORS.ink,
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
    opacity: 0.55,
  },
  btnGuardarText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
