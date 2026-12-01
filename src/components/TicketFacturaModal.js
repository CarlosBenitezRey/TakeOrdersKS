import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Modal,
  TouchableOpacity,
  ScrollView,
  Platform,
  ActivityIndicator,
  Linking,
} from 'react-native';
import facturaService, { DATOS_EMPRESA } from '../services/FacturaService';
import { getEmpresaFiscalData } from '../config/plans';
import { COLORS, POS_COLORS, SPACING, BORDER_RADIUS, TYPOGRAPHY } from '../theme/theme';
import { PRODUCT_CONFIG } from '../config/productConfig';

const formatPrice = (value) => Number(value || 0).toLocaleString('es-AR');

const SIFEN_ESTADOS_UI = {
  aprobado: {
    label: 'APROBADO SIFEN',
    bg: '#ECFDF5',
    text: '#047857',
    border: '#A7F3D0',
  },
  pendiente: {
    label: 'PENDIENTE SIFEN',
    bg: '#FFF8E8',
    text: '#A66A16',
    border: '#FDE68A',
  },
  rechazado: {
    label: 'RECHAZADO SIFEN',
    bg: '#FFF1F2',
    text: '#BE123C',
    border: '#FECDD3',
  },
  error: {
    label: 'ERROR ENVÍO SIFEN',
    bg: '#FFF1F2',
    text: '#BE123C',
    border: '#FECDD3',
  },
  local: {
    label: 'COMPROBANTE INTERNO',
    bg: POS_COLORS.surface,
    text: POS_COLORS.muted,
    border: POS_COLORS.line,
  },
};

export default function TicketFacturaModal({
  visible,
  onClose,
  factura,
  items = [],
  sucursalNombre = 'Sucursal Principal',
  empresaData = null,
  onFacturaUpdated = null,
}) {
  const [modo, setModo] = useState('ticket'); // 'ticket' | 'legal'
  const [facturaLocal, setFacturaLocal] = useState(factura);
  const [syncingSifen, setSyncingSifen] = useState(false);
  const [sifenFeedback, setSifenFeedback] = useState('');

  useEffect(() => {
    setFacturaLocal(factura);
    setSifenFeedback('');
  }, [factura]);

  const doc = facturaLocal || factura;
  if (!doc) return null;

  const empresa = getEmpresaFiscalData(empresaData, DATOS_EMPRESA);
  const calculo = facturaService.calcularIVA(doc.total);
  const fechaStr = new Date(doc.created_at || Date.now()).toLocaleString('es-PY');
  const estadoKey = (doc.estado_sifen || 'local').toLowerCase();
  const sifenBadge = SIFEN_ESTADOS_UI[estadoKey] || SIFEN_ESTADOS_UI.local;

  const handleImprimir = () => {
    facturaService.imprimirTicket(doc, items, sucursalNombre, empresaData);
  };

  const handleEmitirSifen = async () => {
    try {
      setSyncingSifen(true);
      setSifenFeedback('');
      const actualizada = await facturaService.emitirFacturaSifen(doc.id);
      if (actualizada) {
        setFacturaLocal((prev) => ({ ...prev, ...actualizada }));
        if (typeof onFacturaUpdated === 'function') {
          onFacturaUpdated(actualizada);
        }
      }
    } catch (error) {
      setSifenFeedback(error.message || 'No se pudo emitir en Sifende');
    } finally {
      setSyncingSifen(false);
    }
  };

  const handleConsultarEstadoSifen = async () => {
    try {
      setSyncingSifen(true);
      setSifenFeedback('');
      const actualizada = await facturaService.consultarEstadoSifen(doc.id);
      if (actualizada) {
        setFacturaLocal((prev) => ({ ...prev, ...actualizada }));
        if (typeof onFacturaUpdated === 'function') {
          onFacturaUpdated(actualizada);
        }
      }
    } catch (error) {
      setSifenFeedback(error.message || 'No se pudo consultar el estado en Sifende');
    } finally {
      setSyncingSifen(false);
    }
  };

  const renderBloqueSifen = () => {
    const mostrarBloque =
      Boolean(doc.cdc) ||
      estadoKey !== 'local' ||
      Boolean(empresaData?.sifen_habilitado);

    if (!mostrarBloque) return null;

    return (
      <View style={styles.sifenBox}>
        <View style={styles.sifenTopRow}>
          <Text style={styles.sifenBoxTitle}>SIFEN / Sifende</Text>
          <View
            style={[
              styles.sifenPill,
              {
                backgroundColor: sifenBadge.bg,
                borderColor: sifenBadge.border,
              },
            ]}
          >
            <Text style={[styles.sifenPillText, { color: sifenBadge.text }]}>
              {sifenBadge.label}
              {doc.sifen_ambiente === 'sandbox' ? ' · SANDBOX' : ''}
            </Text>
          </View>
        </View>

        {doc.cdc ? (
          <Text style={styles.sifenCdc} selectable>
            CDC: {doc.cdc}
          </Text>
        ) : null}

        {doc.sifen_mensaje ? (
          <Text style={styles.sifenMsg}>{doc.sifen_mensaje}</Text>
        ) : null}

        {sifenFeedback ? (
          <Text style={styles.sifenErrorMsg}>{sifenFeedback}</Text>
        ) : null}

        <View style={styles.sifenActionsRow}>
          {(!doc.cdc || estadoKey === 'error' || estadoKey === 'rechazado') && (
            <TouchableOpacity
              style={styles.sifenActionBtn}
              onPress={handleEmitirSifen}
              disabled={syncingSifen}
            >
              {syncingSifen ? (
                <ActivityIndicator size="small" color={POS_COLORS.primaryDark} />
              ) : (
                <Text style={styles.sifenActionBtnText}>
                  {doc.cdc ? 'Reenviar a SIFEN' : 'Emitir en SIFEN'}
                </Text>
              )}
            </TouchableOpacity>
          )}

          {doc.cdc && estadoKey === 'pendiente' && (
            <TouchableOpacity
              style={styles.sifenActionBtn}
              onPress={handleConsultarEstadoSifen}
              disabled={syncingSifen}
            >
              {syncingSifen ? (
                <ActivityIndicator size="small" color={POS_COLORS.primaryDark} />
              ) : (
                <Text style={styles.sifenActionBtnText}>Consultar Estado</Text>
              )}
            </TouchableOpacity>
          )}

          {(doc.sifen_qr_url || doc.sifen_kude_url) && (
            <TouchableOpacity
              style={styles.sifenActionBtn}
              onPress={() =>
                Linking.openURL(doc.sifen_qr_url || doc.sifen_kude_url).catch(() => {})
              }
            >
              <Text style={styles.sifenActionBtnText}>Ver KuDE / QR</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* ── BARRA SUPERIOR CON ACCIONES ─────────────────────────────────── */}
          <View style={styles.topBar}>
            <View style={styles.modeSwitcher}>
              <TouchableOpacity
                style={[
                  styles.modeButton,
                  modo === 'ticket' && styles.modeButtonActive,
                ]}
                onPress={() => setModo('ticket')}
              >
                <Text
                  style={[
                    styles.modeButtonText,
                    modo === 'ticket' && styles.modeButtonTextActive,
                  ]}
                >
                  🧾 Ticket Térmico
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modeButton,
                  modo === 'legal' && styles.modeButtonActive,
                ]}
                onPress={() => setModo('legal')}
              >
                <Text
                  style={[
                    styles.modeButtonText,
                    modo === 'legal' && styles.modeButtonTextActive,
                  ]}
                >
                  📄 Factura Legal
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* ── CUERPO DEL COMPROBANTE ──────────────────────────────────────── */}
          <ScrollView
            style={styles.scrollContent}
            contentContainerStyle={styles.scrollInner}
            showsVerticalScrollIndicator={false}
          >
            {modo === 'ticket' ? (
              // ─── TICKET TÉRMICO (ESTILO COMANDA) ─────────────────────────
              <View style={styles.thermalTicket}>
                <View style={styles.thermalHeader}>
                  <Text style={styles.thermalBrand}>{empresa.nombreFantasia}</Text>
                  <Text style={styles.thermalCompany}>{empresa.razonSocial}</Text>
                  <Text style={styles.thermalInfo}>RUC: {empresa.ruc}</Text>
                  <Text style={styles.thermalInfo}>Timbrado N°: {empresa.timbrado}</Text>
                  <Text style={styles.thermalInfo}>{empresa.vigencia}</Text>
                  <Text style={styles.thermalInfo}>{sucursalNombre}</Text>
                </View>

                <View style={styles.dashedLine} />

                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>FACTURA:</Text>
                  <Text style={styles.receiptValueBold}>{doc.numero_factura}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>FECHA:</Text>
                  <Text style={styles.receiptValue}>{fechaStr}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>CLIENTE:</Text>
                  <Text style={styles.receiptValueBold}>{doc.cliente_nombre}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>RUC / CI:</Text>
                  <Text style={styles.receiptValue}>{doc.cliente_ruc}</Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>CONDICIÓN:</Text>
                  <Text style={styles.receiptValue}>
                    {doc.condicion_venta?.toUpperCase()}
                  </Text>
                </View>
                <View style={styles.receiptRow}>
                  <Text style={styles.receiptLabel}>PAGO:</Text>
                  <Text style={styles.receiptValue}>
                    {doc.metodo_pago?.toUpperCase()}
                  </Text>
                </View>
                {doc.pedido?.mesa && (
                  <View style={styles.receiptRow}>
                    <Text style={styles.receiptLabel}>MESA:</Text>
                    <Text style={styles.receiptValue}>{doc.pedido.mesa}</Text>
                  </View>
                )}

                <View style={styles.dashedLine} />

                {/* Tabla de ítems */}
                <View style={styles.itemsHeader}>
                  <Text style={[styles.itemsCol, { flex: 2 }]}>DESCRIPCIÓN</Text>
                  <Text style={[styles.itemsCol, { flex: 1, textAlign: 'right' }]}>
                    TOTAL
                  </Text>
                </View>
                <View style={styles.solidLine} />

                {items.map((it, idx) => (
                  <View key={idx} style={styles.itemRow}>
                    <Text style={[styles.itemText, { flex: 2 }]}>
                      {it.cantidad}x {it.nombre}
                    </Text>
                    <Text style={[styles.itemText, { flex: 1, textAlign: 'right' }]}>
                      Gs. {formatPrice(it.precio * it.cantidad)}
                    </Text>
                  </View>
                ))}

                <View style={styles.dashedLine} />

                {/* Total */}
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>TOTAL A PAGAR:</Text>
                  <Text style={styles.totalValue}>Gs. {formatPrice(doc.total)}</Text>
                </View>

                <View style={styles.dashedLine} />

                {/* Liquidación de IVA */}
                <View style={styles.ivaBox}>
                  <Text style={styles.ivaTitle}>LIQUIDACIÓN DEL IVA</Text>
                  <View style={styles.ivaRow}>
                    <Text style={styles.ivaText}>Gravadas 10%:</Text>
                    <Text style={styles.ivaText}>Gs. {formatPrice(calculo.gravada10)}</Text>
                  </View>
                  <View style={styles.ivaRow}>
                    <Text style={styles.ivaText}>Liquidación IVA 10%:</Text>
                    <Text style={styles.ivaText}>Gs. {formatPrice(calculo.iva10)}</Text>
                  </View>
                  <View style={[styles.ivaRow, { marginTop: 2 }]}>
                    <Text style={styles.ivaTextBold}>TOTAL IVA:</Text>
                    <Text style={styles.ivaTextBold}>Gs. {formatPrice(calculo.totalIva)}</Text>
                  </View>
                </View>

                <View style={styles.dashedLine} />

                <View style={styles.thermalFooter}>
                  <Text style={styles.footerThanks}>¡GRACIAS POR SU PREFERENCIA!</Text>
                  <Text style={styles.footerLegal}>
                    Original: Cliente · Duplicado: Archivo Tributario
                  </Text>
                  <Text style={styles.barcodeSim}>||| || ||||| |||| ||| |||| || |||</Text>
                </View>

                {renderBloqueSifen()}
              </View>
            ) : (
              // ─── FACTURA LEGAL FORMATO A4 ─────────────────────────────────
              <View style={styles.legalInvoice}>
                <View style={styles.legalTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.legalBrand}>{empresa.nombreFantasia}</Text>
                    <Text style={styles.legalText}>{empresa.razonSocial}</Text>
                    <Text style={styles.legalText}>{empresa.actividad}</Text>
                    <Text style={styles.legalText}>{empresa.direccion}</Text>
                    <Text style={styles.legalText}>Tel: {empresa.telefono}</Text>
                  </View>
                  <View style={styles.legalTimbradoBox}>
                    <Text style={styles.legalTimbradoTitle}>TIMBRADO N°</Text>
                    <Text style={styles.legalTimbradoVal}>{empresa.timbrado}</Text>
                    <Text style={styles.legalTimbradoDate}>{empresa.vigencia}</Text>
                    <Text style={styles.legalRucBox}>RUC: {empresa.ruc}</Text>
                    <Text style={styles.legalFacturaNum}>N° {doc.numero_factura}</Text>
                  </View>
                </View>

                <View style={styles.legalClientBox}>
                  <View style={styles.legalRow}>
                    <Text style={styles.legalLabel}>Fecha de Emisión: </Text>
                    <Text style={styles.legalVal}>{fechaStr}</Text>
                  </View>
                  <View style={styles.legalRow}>
                    <Text style={styles.legalLabel}>Nombre o Razón Social: </Text>
                    <Text style={styles.legalVal}>{doc.cliente_nombre}</Text>
                  </View>
                  <View style={styles.legalRow}>
                    <Text style={styles.legalLabel}>RUC / C.I.: </Text>
                    <Text style={styles.legalVal}>{doc.cliente_ruc}</Text>
                    <Text style={[styles.legalLabel, { marginLeft: 16 }]}>Condición: </Text>
                    <Text style={styles.legalVal}>{doc.condicion_venta?.toUpperCase()}</Text>
                  </View>
                </View>

                {/* Tabla de ítems formal */}
                <View style={styles.legalTable}>
                  <View style={styles.legalTableHeader}>
                    <Text style={[styles.legalTh, { width: 40 }]}>CANT.</Text>
                    <Text style={[styles.legalTh, { flex: 2 }]}>DESCRIPCIÓN</Text>
                    <Text style={[styles.legalTh, { flex: 1, textAlign: 'right' }]}>P. UNIT.</Text>
                    <Text style={[styles.legalTh, { flex: 1, textAlign: 'right' }]}>VALOR 10%</Text>
                  </View>

                  {items.map((it, idx) => (
                    <View key={idx} style={styles.legalTableRow}>
                      <Text style={[styles.legalTd, { width: 40 }]}>{it.cantidad}</Text>
                      <Text style={[styles.legalTd, { flex: 2 }]}>{it.nombre}</Text>
                      <Text style={[styles.legalTd, { flex: 1, textAlign: 'right' }]}>
                        {formatPrice(it.precio)}
                      </Text>
                      <Text style={[styles.legalTd, { flex: 1, textAlign: 'right' }]}>
                        {formatPrice(it.precio * it.cantidad)}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Subtotales y Total */}
                <View style={styles.legalTotalBox}>
                  <Text style={styles.legalTotalLabel}>SUBTOTAL:</Text>
                  <Text style={styles.legalTotalVal}>Gs. {formatPrice(doc.total)}</Text>
                </View>
                <View style={styles.legalTotalBoxFinal}>
                  <Text style={styles.legalTotalLabelFinal}>TOTAL A PAGAR:</Text>
                  <Text style={styles.legalTotalValFinal}>
                    Gs. {formatPrice(doc.total)}
                  </Text>
                </View>

                <View style={styles.legalIvaGrid}>
                  <Text style={styles.legalIvaItem}>
                    Liquidación IVA: (5%): 0 · (10%): Gs. {formatPrice(calculo.iva10)} · TOTAL IVA: Gs. {formatPrice(calculo.totalIva)}
                  </Text>
                </View>

                {renderBloqueSifen()}
              </View>
            )}
          </ScrollView>

          {/* ── BOTONES DE ACCIÓN INFERIORES ─────────────────────────────────── */}
          <View style={styles.bottomBar}>
            {Platform.OS === 'web' && (
              <TouchableOpacity
                style={styles.printButton}
                onPress={handleImprimir}
              >
                <Text style={styles.printButtonText}>🖨️ Imprimir / Guardar PDF</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.doneButton} onPress={onClose}>
              <Text style={styles.doneButtonText}>Cerrar Comprobante</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 13, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  container: {
    backgroundColor: POS_COLORS.canvas,
    borderRadius: BORDER_RADIUS.lg,
    width: '100%',
    maxWidth: 480,
    maxHeight: '92%',
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    overflow: 'hidden',
    shadowColor: '#07130D',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 12,
  },
  topBar: {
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
  },
  modeSwitcher: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: BORDER_RADIUS.md,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  modeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BORDER_RADIUS.sm,
  },
  modeButtonActive: {
    backgroundColor: POS_COLORS.surfaceStrong,
  },
  modeButtonText: {
    fontSize: 12,
    color: 'rgba(232, 242, 235, 0.85)',
    fontWeight: '600',
  },
  modeButtonTextActive: {
    color: POS_COLORS.primaryDark,
    fontWeight: '800',
  },
  closeBtn: {
    width: 34,
    height: 34,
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
  scrollContent: {
    padding: SPACING.md,
  },
  scrollInner: {
    alignItems: 'center',
    paddingBottom: SPACING.md,
  },

  // ─── TICKET TÉRMICO ────────────────────────────────────────────────────────
  thermalTicket: {
    backgroundColor: '#FFFDF9',
    width: '100%',
    maxWidth: 340,
    padding: 16,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 4,
  },
  thermalHeader: {
    alignItems: 'center',
    marginBottom: 8,
  },
  thermalBrand: {
    fontSize: 18,
    fontWeight: '900',
    color: '#111',
    letterSpacing: 1,
  },
  thermalCompany: {
    fontSize: 11,
    color: '#333',
    fontWeight: '600',
  },
  thermalInfo: {
    fontSize: 10,
    color: '#555',
  },
  dashedLine: {
    borderBottomWidth: 1,
    borderColor: '#999',
    borderStyle: 'dashed',
    marginVertical: 8,
  },
  solidLine: {
    borderBottomWidth: 1,
    borderColor: '#222',
    marginVertical: 4,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 1,
  },
  receiptLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#444',
  },
  receiptValue: {
    fontSize: 11,
    color: '#222',
  },
  receiptValueBold: {
    fontSize: 11,
    fontWeight: '800',
    color: '#000',
  },
  itemsHeader: {
    flexDirection: 'row',
    marginTop: 4,
  },
  itemsCol: {
    fontSize: 10,
    fontWeight: '800',
    color: '#111',
  },
  itemRow: {
    flexDirection: 'row',
    marginVertical: 3,
  },
  itemText: {
    fontSize: 11,
    color: '#222',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 4,
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: '900',
    color: '#000',
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#000',
  },
  ivaBox: {
    paddingVertical: 2,
  },
  ivaTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#333',
    marginBottom: 2,
  },
  ivaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ivaText: {
    fontSize: 10,
    color: '#555',
  },
  ivaTextBold: {
    fontSize: 10,
    fontWeight: '800',
    color: '#111',
  },
  thermalFooter: {
    alignItems: 'center',
    marginTop: 4,
  },
  footerThanks: {
    fontSize: 11,
    fontWeight: '800',
    color: '#222',
    marginTop: 2,
  },
  footerLegal: {
    fontSize: 9,
    color: '#666',
    marginTop: 2,
  },
  barcodeSim: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    letterSpacing: 2,
    fontSize: 12,
    color: '#333',
    marginTop: 6,
  },

  // ─── FACTURA LEGAL A4 ──────────────────────────────────────────────────────
  legalInvoice: {
    backgroundColor: '#FFFFFF',
    width: '100%',
    padding: 14,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#CCC',
  },
  legalTop: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#222',
    paddingBottom: 8,
  },
  legalBrand: {
    fontSize: 16,
    fontWeight: '900',
    color: '#1B365D',
  },
  legalText: {
    fontSize: 10,
    color: '#333',
  },
  legalTimbradoBox: {
    borderWidth: 1,
    borderColor: '#1B365D',
    borderRadius: 4,
    padding: 6,
    alignItems: 'center',
    width: 150,
  },
  legalTimbradoTitle: {
    fontSize: 9,
    fontWeight: '700',
    color: '#1B365D',
  },
  legalTimbradoVal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#000',
  },
  legalTimbradoDate: {
    fontSize: 8,
    color: '#555',
  },
  legalRucBox: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  legalFacturaNum: {
    fontSize: 11,
    fontWeight: '800',
    color: '#C0392B',
    marginTop: 2,
  },
  legalClientBox: {
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 4,
    padding: 6,
    marginVertical: 8,
  },
  legalRow: {
    flexDirection: 'row',
    marginVertical: 1,
  },
  legalLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#444',
  },
  legalVal: {
    fontSize: 10,
    color: '#111',
  },
  legalTable: {
    borderWidth: 1,
    borderColor: '#CCC',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 4,
  },
  legalTableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F0F4F8',
    padding: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#CCC',
  },
  legalTh: {
    fontSize: 9,
    fontWeight: '800',
    color: '#1B365D',
  },
  legalTableRow: {
    flexDirection: 'row',
    padding: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
  },
  legalTd: {
    fontSize: 10,
    color: '#333',
  },
  legalTotalBox: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingTop: 6,
    gap: 8,
  },
  legalTotalLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#555',
  },
  legalTotalVal: {
    fontSize: 11,
    fontWeight: '700',
    color: '#111',
  },
  legalTotalBoxFinal: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingVertical: 4,
    gap: 8,
  },
  legalTotalLabelFinal: {
    fontSize: 13,
    fontWeight: '900',
    color: '#000',
  },
  legalTotalValFinal: {
    fontSize: 14,
    fontWeight: '900',
    color: '#1B365D',
  },
  legalIvaGrid: {
    borderTopWidth: 1,
    borderTopColor: '#222',
    paddingTop: 4,
    marginTop: 6,
  },
  legalIvaItem: {
    fontSize: 9,
    color: '#333',
    fontStyle: 'italic',
  },

  // ─── BOTONES INFERIORES ────────────────────────────────────────────────────
  bottomBar: {
    padding: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: POS_COLORS.line,
    backgroundColor: POS_COLORS.surfaceStrong,
    gap: 8,
  },
  printButton: {
    backgroundColor: POS_COLORS.primaryDark,
    height: 44,
    borderRadius: BORDER_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  printButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  doneButton: {
    backgroundColor: POS_COLORS.surface,
    height: 40,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    justifyContent: 'center',
    alignItems: 'center',
  },
  doneButtonText: {
    color: POS_COLORS.ink,
    fontWeight: '700',
    fontSize: 13,
  },
  sifenBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  sifenTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sifenBoxTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: POS_COLORS.ink,
  },
  sifenPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
  },
  sifenPillText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  sifenCdc: {
    marginTop: 6,
    fontSize: 10,
    color: POS_COLORS.ink,
    fontWeight: '700',
  },
  sifenMsg: {
    marginTop: 3,
    fontSize: 10,
    color: POS_COLORS.muted,
  },
  sifenErrorMsg: {
    marginTop: 4,
    fontSize: 10.5,
    color: '#BE123C',
    fontWeight: '700',
  },
  sifenActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  sifenActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    backgroundColor: POS_COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#C7DDCE',
  },
  sifenActionBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
});
