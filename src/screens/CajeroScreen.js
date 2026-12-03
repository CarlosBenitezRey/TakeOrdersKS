import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Pressable,
  FlatList,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Modal,
  SafeAreaView,
  Platform,
  StatusBar,
  Image,
  useWindowDimensions,
  Animated,
  Easing,
} from 'react-native';
import orderService from '../services/OrderService';
import productService from '../services/ProductService';
import statsService from '../services/StatsService';
import authService from '../services/AuthService';
import carritoService from '../services/CarritoService';
import rucService from '../services/RucService';
import PersonalScreen from './admin/PersonalScreen';
import PagosScreen from './admin/PagosScreen';
import facturaService from '../services/FacturaService';
import FacturasScreen from './admin/FacturasScreen';
import TicketFacturaModal from '../components/TicketFacturaModal';
import ProductGridSkeleton from '../components/ProductGridSkeleton';
import BalanceScreen from './admin/BalanceScreen';
import MenuCmsScreen from './admin/MenuCmsScreen';
import MiPlanScreen from './admin/MiPlanScreen';
import EmpresaConfigScreen from './admin/EmpresaConfigScreen';
import {
  COLORS,
  POS_COLORS,
  SPACING,
  BORDER_RADIUS,
  TYPOGRAPHY,
} from '../theme/theme';
import { getProductImage, APP_ICONS, getCategoryIcon } from '../theme/assets';
import { PRODUCT_CONFIG } from '../config/productConfig';
import { hasAdminAccess, getRoleLabel } from '../config/roles';
import { hasPlanModule, resolvePlan } from '../config/plans';

// ─── Utilidades de formato y estética estilo Spotify ──────────────────────────

const formatPrice = (value) => Number(value || 0).toLocaleString('es-AR');

const FONT_BODY = Platform.select({
  ios: 'Avenir Next',
  android: 'sans-serif',
  web: 'Avenir Next, Inter, system-ui, sans-serif',
});

// ─── Componente Principal ─────────────────────────────────────────────────────

export default function CajeroScreen({
  userProfile,
  onSwitchView,
  onNavigateDelivery,
  onEmpresaUpdated,
}) {
  // ─── Lógica Responsive (Móvil, Tablet, Desktop) ──────────────────────────────
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isMobile = windowWidth < 600;
  const isShortHeight = windowHeight < 560;
  const isTablet = windowWidth >= 600 && windowWidth < 1024;
  const isTabletDevice = windowWidth >= 600 && windowWidth <= 1180;

  // Cantidad de columnas dinámicas para la grilla
  const numColumns = isMobile ? 2 : isTablet ? 3 : 4;

  // Ancho simétrico para alinear Header, Search, Grilla y Carrito
  const containerWidth = Math.min(1150, windowWidth - (isMobile ? 20 : 32));
  const floatingCartWidth = isMobile
    ? containerWidth
    : Math.min(isTabletDevice ? 720 : 760, containerWidth - 24);
  const floatingCartBottom = isMobile ? 16 : isTabletDevice ? 42 : 24;

  // Dimensiones proporcionales calculadas para cada tarjeta
  const cardGap = isMobile ? 10 : 14;
  const cardWidth = Math.floor((containerWidth - (numColumns - 1) * cardGap) / numColumns);
  const cardHeight = isMobile ? 124 : isTablet ? 136 : 146;
  const cardTitleSize = isMobile ? 13.5 : isTablet ? 14.5 : 15;
  const cardTitleLineHeight = isMobile ? 17 : isTablet ? 18 : 19;
  const cardPriceSize = isMobile ? 13 : isTablet ? 14 : 15;
  const cardImageSize = isMobile ? 76 : isTablet ? 90 : 100;

  // Estado del catálogo
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [loading, setLoading] = useState(true);

  // Estado de búsqueda y filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [selectedSucursalId, setSelectedSucursalId] = useState(
    userProfile?.sucursal_id || 'all'
  );

  // Estado del carrito y formulario de pedido
  const [carrito, setCarrito] = useState([]);
  const [isCartVisible, setIsCartVisible] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [tipoPedido, setTipoPedido] = useState('local'); // 'local' | 'retiro' | 'delivery'
  const [mesa, setMesa] = useState('');
  const [cliente, setCliente] = useState('');
  const [telefonoDelivery, setTelefonoDelivery] = useState('');
  const [direccionDelivery, setDireccionDelivery] = useState('');
  const [ubicacionUrl, setUbicacionUrl] = useState('');
  const [notas, setNotas] = useState('');
  const [metodoPago, setMetodoPago] = useState('efectivo');

  // Estado de UI
  const [statusMessage, setStatusMessage] = useState({ text: '', type: '' });
  const [isDrawerVisible, setIsDrawerVisible] = useState(false);
  const [drawerActiveTab, setDrawerActiveTab] = useState('servicios');
  const [pedidoAEliminar, setPedidoAEliminar] = useState(null);

  // Animaciones del menú lateral (despliegue de derecha a izquierda)
  const drawerSlideAnim = useRef(new Animated.Value(500)).current;
  const drawerBackdropAnim = useRef(new Animated.Value(0)).current;

  const openDrawer = () => {
    drawerSlideAnim.setValue(500);
    drawerBackdropAnim.setValue(0);
    setIsDrawerVisible(true);
    Animated.parallel([
      Animated.timing(drawerSlideAnim, {
        toValue: 0,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(drawerBackdropAnim, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeDrawer = (callback) => {
    Animated.parallel([
      Animated.timing(drawerSlideAnim, {
        toValue: 500,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(drawerBackdropAnim, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setIsDrawerVisible(false);
      if (typeof callback === 'function') {
        callback();
      }
    });
  };

  // Estado de estadísticas (solo admins)
  const [isStatsVisible, setIsStatsVisible] = useState(false);
  const [statsInitialTab, setStatsInitialTab] = useState('estado_resultados');
  const [loadingStats, setLoadingStats] = useState(false);
  const [stats, setStats] = useState({
    totalVentas: 0,
    productosMasVendidos: [],
    metodosPago: { efectivo: 0, tarjeta: 0, transferencia: 0, qr: 0 },
    transacciones: [],
  });

  // Estado de módulos admin y facturación
  const [isPersonalVisible, setIsPersonalVisible] = useState(false);
  const [personalInitialOpenForm, setPersonalInitialOpenForm] = useState(false);
  const [isPagosVisible, setIsPagosVisible] = useState(false);
  const [pagosInitialTab, setPagosInitialTab] = useState('salarios');
  const [pagosInitialModal, setPagosInitialModal] = useState(null);
  const [isFacturasVisible, setIsFacturasVisible] = useState(false);
  const [isCmsVisible, setIsCmsVisible] = useState(false);
  const [cmsInitialTab, setCmsInitialTab] = useState('platos');
  const [isMiPlanVisible, setIsMiPlanVisible] = useState(false);
  const [isEmpresaConfigVisible, setIsEmpresaConfigVisible] = useState(false);
  const [ultimoComprobante, setUltimoComprobante] = useState(null);
  const [pizzaModalProducto, setPizzaModalProducto] = useState(null);
  const [pizzaSegundaMitad, setPizzaSegundaMitad] = useState(null);
  const [pizzaConBorde, setPizzaConBorde] = useState(false);
  const [clienteRuc, setClienteRuc] = useState('');
  const [condicionVenta, setCondicionVenta] = useState('contado');
  const [rucLookup, setRucLookup] = useState({
    status: 'idle',
    data: null,
    error: '',
  });
  const rucRequestId = useRef(0);
  const rucAbortController = useRef(null);

  const esAdmin = hasAdminAccess(userProfile);
  const planActual = resolvePlan(userProfile);
  const puedeVerBalance = hasPlanModule(userProfile, 'balance_avanzado');
  const puedeVerPersonal = hasPlanModule(userProfile, 'personal');
  const puedeVerPagos = hasPlanModule(userProfile, 'pagos');
  const puedeVerCms = hasPlanModule(userProfile, 'cms');
  const puedeVerFacturacion = hasPlanModule(userProfile, 'facturacion');

  // ─── Carga inicial ────────────────────────────────────────────────────────────

  useEffect(() => {
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    try {
      setLoading(true);
      // ProductService carga productos, categorías y sucursales en paralelo
      const { productos, categorias, sucursales } = await productService.cargarCatalogo();
      setProductos(productos);
      setCategorias(categorias);
      setSucursales(sucursales);
    } catch (error) {
      console.error('Error cargando datos:', error.message);
      showStatus('Error al conectar con Supabase', 'error');
    } finally {
      setLoading(false);
    }
  };

  // ─── Estadísticas ─────────────────────────────────────────────────────────────

  const cargarEstadisticas = async (sucursalIdParam) => {
    try {
      setLoadingStats(true);
      const targetSucursal =
        sucursalIdParam !== undefined ? sucursalIdParam : selectedSucursalId;

      // StatsService maneja toda la lógica de cálculo
      const resultado = await statsService.cargarEstadisticas(
        targetSucursal,
        userProfile?.sucursal_id
      );
      setStats(resultado);
    } catch (error) {
      console.error('Error cargando estadísticas:', error.message);
      showStatus('Error al cargar estadísticas', 'error');
    } finally {
      setLoadingStats(false);
    }
  };

  // ─── Handlers del Carrito (delegados a CarritoService) ───────────────────────

  const agregarProducto = (producto) => {
    setCarrito((prev) => carritoService.agregar(prev, producto));
  };

  const handleSeleccionarProductoCatalogo = (producto) => {
    const permiteBorde =
      producto?.permite_borde_relleno !== undefined
        ? Boolean(producto.permite_borde_relleno)
        : productService.esProductoPizza(producto, categorias);

    if (permiteBorde) {
      setPizzaModalProducto(producto);
      setPizzaSegundaMitad(null);
      setPizzaConBorde(false);
      return;
    }

    agregarProducto(producto);
  };

  const cerrarModalPizza = () => {
    setPizzaModalProducto(null);
    setPizzaSegundaMitad(null);
    setPizzaConBorde(false);
  };

  const confirmarAgregarPizzaPersonalizada = () => {
    if (!pizzaModalProducto) return;
    const variante = carritoService.crearVariantePizza(pizzaModalProducto, {
      conBordeRelleno: pizzaConBorde,
      segundaMitad: pizzaSegundaMitad,
    });
    agregarProducto(variante);
    cerrarModalPizza();
  };

  const disminuirProducto = (producto) => {
    setCarrito((prev) => carritoService.disminuir(prev, producto));
  };

  const eliminarProducto = (productoOrKey) => {
    setCarrito((prev) => carritoService.eliminar(prev, productoOrKey));
  };

  const consultarRuc = async (value = clienteRuc, { automatic = false } = {}) => {
    const ruc = rucService.formatearEntrada(value);

    if (!rucService.esConsultaValida(ruc)) {
      if (!automatic) {
        setRucLookup({
          status: 'error',
          data: null,
          error: 'Ingresá el RUC completo con su dígito verificador.',
        });
      }
      return;
    }

    rucAbortController.current?.abort();
    const controller = new AbortController();
    const requestId = rucRequestId.current + 1;
    rucRequestId.current = requestId;
    rucAbortController.current = controller;

    setRucLookup({ status: 'loading', data: null, error: '' });

    try {
      const contribuyente = await rucService.buscarPorNumero(ruc, {
        signal: controller.signal,
      });

      if (requestId !== rucRequestId.current) return;

      setClienteRuc(contribuyente.ruc);
      setCliente(contribuyente.razonSocial);
      setRucLookup({ status: 'success', data: contribuyente, error: '' });
    } catch (error) {
      if (error.name === 'AbortError' || requestId !== rucRequestId.current) return;

      setRucLookup({
        status: 'error',
        data: null,
        error:
          error.code === 'RUC_NOT_FOUND' || error.code === 'INVALID_RUC'
            ? error.message
            : 'No pudimos consultar TuRuc. Podés completar los datos manualmente.',
      });
    }
  };

  const handleRucChange = (value) => {
    const razonSocialSeleccionada = rucLookup.data?.razonSocial;
    rucAbortController.current?.abort();
    rucRequestId.current += 1;
    setClienteRuc(rucService.formatearEntrada(value));
    if (
      razonSocialSeleccionada &&
      cliente.trim() === razonSocialSeleccionada.trim()
    ) {
      setCliente('');
    }
    setRucLookup({ status: 'idle', data: null, error: '' });
  };

  const limpiarRuc = () => {
    const razonSocialSeleccionada = rucLookup.data?.razonSocial;
    rucAbortController.current?.abort();
    rucRequestId.current += 1;
    setClienteRuc('');
    if (
      razonSocialSeleccionada &&
      cliente.trim() === razonSocialSeleccionada.trim()
    ) {
      setCliente('');
    }
    setRucLookup({ status: 'idle', data: null, error: '' });
  };

  useEffect(() => {
    if (
      !rucService.esRucCompleto(clienteRuc) ||
      rucLookup.status !== 'idle'
    ) {
      return undefined;
    }

    const timeoutId = setTimeout(() => {
      consultarRuc(clienteRuc, { automatic: true });
    }, 650);

    return () => clearTimeout(timeoutId);
  }, [clienteRuc, rucLookup.status]);

  useEffect(
    () => () => {
      rucAbortController.current?.abort();
    },
    []
  );

  // Cerrar automáticamente el modal de pedido si el carrito queda vacío
  useEffect(() => {
    if (isCartVisible && carrito.length === 0) {
      setIsCartVisible(false);
    }
  }, [carrito.length, isCartVisible]);

  // ─── Handler de Pedido ────────────────────────────────────────────────────────

  const guardarPedido = async () => {
    if (carrito.length === 0) return;

    if (
      tipoPedido === 'delivery' &&
      !direccionDelivery.trim() &&
      !ubicacionUrl.trim()
    ) {
      showStatus(
        'Para delivery ingresá la dirección o pegá la URL de ubicación',
        'error'
      );
      return;
    }

    try {
      setSavingOrder(true);

      // OrderService maneja toda la lógica: validación, cálculo de total, FK check y persistencia
      const nuevoPedido = await orderService.crearPedido(carrito, {
        tipoPedido,
        mesa,
        cliente,
        telefono: telefonoDelivery,
        direccion: direccionDelivery,
        ubicacionUrl,
        notas,
        metodoPago,
        sucursalId: userProfile?.sucursal_id || null,
        usuarioId: userProfile?.id || null,
      });

      // Clonar ítems del carrito para el comprobante
      const itemsComprobante = [...carrito];
      const rucEmitido = clienteRuc;
      const condEmitida = condicionVenta;
      const pagoEmitido = metodoPago;
      const clienteEmitido = cliente;

      // Reset del formulario tras éxito
      setCarrito(carritoService.vaciar());
      setTipoPedido('local');
      setMesa('');
      setCliente('');
      setTelefonoDelivery('');
      setDireccionDelivery('');
      setUbicacionUrl('');
      setNotas('');
      setClienteRuc('');
      setRucLookup({ status: 'idle', data: null, error: '' });
      setCondicionVenta('contado');
      setMetodoPago('efectivo');
      setIsCartVisible(false);
      showStatus('¡Pedido enviado con éxito!', 'success');

      // Generar automáticamente la factura legal / comprobante
      try {
        if (nuevoPedido && nuevoPedido.id) {
          const facturaGenerada = await facturaService.generarFacturaDePedido(
            nuevoPedido,
            itemsComprobante,
            {
              clienteNombre: clienteEmitido,
              clienteRuc: rucEmitido,
              condicionVenta: condEmitida,
              metodoPago: pagoEmitido,
            },
            userProfile?.id,
            userProfile?.empresa
          );
          setUltimoComprobante({
            factura: facturaGenerada,
            items: facturaGenerada.items,
          });
        }
      } catch (errFactura) {
        console.error('Error generando factura/ticket automático:', errFactura.message);
      }
    } catch (error) {
      console.error('Error guardando pedido:', error.message);
      showStatus('Error al registrar el pedido', 'error');
    } finally {
      setSavingOrder(false);
    }
  };

  const handleEliminarPedido = async (pedidoId) => {
    try {
      setLoadingStats(true);
      await orderService.eliminarPedido(pedidoId);
      showStatus('Pedido eliminado con éxito', 'success');
      setPedidoAEliminar(null);
      cargarEstadisticas();
    } catch (error) {
      console.error('Error eliminando pedido:', error.message);
      showStatus('Error al eliminar el pedido', 'error');
    } finally {
      setLoadingStats(false);
    }
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error('Error al cerrar sesión:', error.message);
      showStatus('Error al cerrar sesión', 'error');
    }
  };

  // ─── Utilidades de UI ─────────────────────────────────────────────────────────

  const showStatus = (text, type = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage({ text: '', type: '' }), 3000);
  };

  const getSucursalName = (sucId) => {
    if (!sucId) return 'Global';
    const found = sucursales.find((s) => s.id === sucId);
    return found ? found.nombre : 'Desconocido';
  };

  // Filtrado de productos: delegado a ProductService
  const productosFiltrados = productService.filtrar(
    productos,
    searchQuery,
    selectedCategoryId
  );

  const selectedCategoryName =
    categorias.find((categoria) => categoria.id === selectedCategoryId)?.nombre ||
    'Todo el menú';

  // Métricas del carrito (solo cálculos, sin lógica de negocio)
  const totalCantidad = carrito.reduce((sum, item) => sum + item.cantidad, 0);
  const totalPrecio = carrito.reduce(
    (sum, item) => sum + item.producto.precio * item.cantidad,
    0
  );

  const renderCartItem = ({ item }) => (
    <View style={[styles.cartItemCard, isMobile && styles.cartItemCardMobile]}>
      <View style={[styles.cartItemInfo, isMobile && styles.cartItemInfoMobile]}>
        <Image
          source={getProductImage(item.producto)}
          style={styles.cartItemImage}
          resizeMode="cover"
        />
        <View style={styles.cartItemNameContainer}>
          <Text style={styles.cartItemName} numberOfLines={2}>
            {item.producto.nombreOriginal || item.producto.nombre}
          </Text>
          {item.producto.conBordeRelleno ? (
            <View style={styles.cartBadgesRow}>
              <View style={[styles.cartCrustBadge, styles.cartCrustBadgeStuffed]}>
                <Text style={[styles.cartCrustBadgeText, styles.cartCrustBadgeTextStuffed]}>
                  Borde relleno Catupiry
                </Text>
              </View>
            </View>
          ) : null}
          <Text style={styles.cartItemPrice}>
            Gs. {formatPrice(item.producto.precio * item.cantidad)}
          </Text>
        </View>
      </View>
      <View style={[styles.cartItemActions, isMobile && styles.cartItemActionsMobile]}>
        <TouchableOpacity
          accessibilityLabel={`Disminuir ${item.producto.nombre}`}
          style={styles.qtyButton}
          onPress={() => disminuirProducto(item.producto)}
        >
          <Text style={styles.qtyButtonText}>−</Text>
        </TouchableOpacity>
        <Text style={styles.qtyText}>{item.cantidad}</Text>
        <TouchableOpacity
          accessibilityLabel={`Agregar ${item.producto.nombre}`}
          style={[styles.qtyButton, styles.qtyButtonAdd]}
          onPress={() => agregarProducto(item.producto)}
        >
          <Text style={[styles.qtyButtonText, styles.qtyButtonTextAdd]}>+</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityLabel={`Eliminar ${item.producto.nombre}`}
          style={styles.removeCartItemButton}
          onPress={() => eliminarProducto(carritoService.getItemKey(item.producto))}
        >
          <Text style={styles.removeCartItemButtonText}>✕</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const pegarUrlPortapapeles = async () => {
    try {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        navigator.clipboard?.readText
      ) {
        const text = await navigator.clipboard.readText();
        if (text) {
          setUbicacionUrl(text.trim());
        }
      }
    } catch (_err) {
      // Si el navegador bloquea lectura directa, el usuario puede pegar manualmente
    }
  };

  const renderOrderForm = () => (
    <View style={[styles.modalFormContainer, isMobile && styles.modalFormContainerMobile]}>
      <View style={styles.formSectionHeading}>
        <Text style={styles.formSectionTitle}>Datos del pedido</Text>
      </View>

      {/* Selector de Modalidad: Local | Retiro | Delivery */}
      <View style={styles.deliveryModeSection}>
        <Text style={styles.formInputLabel}>Modalidad del pedido</Text>
        <View style={styles.deliveryModeRow}>
          {[
            { id: 'local', label: 'En el local' },
            { id: 'retiro', label: 'Retiro' },
            { id: 'delivery', label: 'Delivery' },
          ].map((modo) => {
            const isSelected = tipoPedido === modo.id;
            return (
              <TouchableOpacity
                key={modo.id}
                style={[
                  styles.deliveryModeOption,
                  isSelected && styles.deliveryModeOptionActive,
                ]}
                onPress={() => setTipoPedido(modo.id)}
              >
                <Text
                  style={[
                    styles.deliveryModeOptionText,
                    isSelected && styles.deliveryModeOptionTextActive,
                  ]}
                >
                  {modo.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Campos según modalidad */}
      {tipoPedido === 'local' ? (
        <View style={[styles.formRow, isMobile && styles.formRowMobile]}>
          <View style={[styles.formHalfInputWrapper, isMobile && styles.formInputFull]}>
            <Text style={styles.formInputLabel}>Mesa / destino</Text>
            <TextInput
              style={styles.formInput}
              placeholder=""
              placeholderTextColor={POS_COLORS.muted}
              value={mesa}
              onChangeText={setMesa}
            />
          </View>
          <View style={[styles.formHalfInputWrapper, isMobile && styles.formInputFull]}>
            <Text style={styles.formInputLabel}>Cliente / razón social</Text>
            <TextInput
              style={styles.formInput}
              placeholder=""
              placeholderTextColor={POS_COLORS.muted}
              value={cliente}
              onChangeText={setCliente}
            />
          </View>
        </View>
      ) : null}

      {tipoPedido === 'retiro' ? (
        <View style={[styles.formRow, isMobile && styles.formRowMobile]}>
          <View style={[styles.formHalfInputWrapper, isMobile && styles.formInputFull]}>
            <Text style={styles.formInputLabel}>Nombre del cliente</Text>
            <TextInput
              style={styles.formInput}
              placeholder=""
              placeholderTextColor={POS_COLORS.muted}
              value={cliente}
              onChangeText={setCliente}
            />
          </View>
          <View style={[styles.formHalfInputWrapper, isMobile && styles.formInputFull]}>
            <Text style={styles.formInputLabel}>Teléfono (opcional)</Text>
            <TextInput
              style={styles.formInput}
              placeholder=""
              placeholderTextColor={POS_COLORS.muted}
              value={telefonoDelivery}
              onChangeText={setTelefonoDelivery}
              keyboardType="phone-pad"
            />
          </View>
        </View>
      ) : null}

      {tipoPedido === 'delivery' ? (
        <View style={styles.deliveryDetailsBox}>
          <View style={styles.deliveryDetailsHeader}>
            <Text style={styles.deliveryDetailsTitle}>Datos para Delivery</Text>
          </View>

          <View style={[styles.formRow, isMobile && styles.formRowMobile]}>
            <View style={[styles.formHalfInputWrapper, isMobile && styles.formInputFull]}>
              <Text style={styles.formInputLabel}>Nombre del cliente</Text>
              <TextInput
                style={styles.formInput}
                placeholder=""
                placeholderTextColor={POS_COLORS.muted}
                value={cliente}
                onChangeText={setCliente}
              />
            </View>
            <View style={[styles.formHalfInputWrapper, isMobile && styles.formInputFull]}>
              <Text style={styles.formInputLabel}>Número de teléfono</Text>
              <TextInput
                style={styles.formInput}
                placeholder=""
                placeholderTextColor={POS_COLORS.muted}
                value={telefonoDelivery}
                onChangeText={setTelefonoDelivery}
                keyboardType="phone-pad"
              />
            </View>
          </View>

          <View style={styles.deliveryFieldBlock}>
            <Text style={styles.formInputLabel}>Dirección / Referencia de la casa</Text>
            <TextInput
              style={styles.formInput}
              placeholder=""
              placeholderTextColor={POS_COLORS.muted}
              value={direccionDelivery}
              onChangeText={setDireccionDelivery}
            />
          </View>

          <View style={styles.deliveryFieldBlock}>
            <View style={styles.deliveryUrlHeaderRow}>
              <Text style={styles.formInputLabel}>Link de ubicación (Google Maps)</Text>
              {Platform.OS === 'web' && (
                <TouchableOpacity
                  style={styles.miniActionPill}
                  onPress={pegarUrlPortapapeles}
                >
                  <Text style={styles.miniActionPillText}>Pegar link</Text>
                </TouchableOpacity>
              )}
            </View>

            <TextInput
              style={styles.formInput}
              placeholder=""
              placeholderTextColor={POS_COLORS.muted}
              value={ubicacionUrl}
              onChangeText={setUbicacionUrl}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        </View>
      ) : null}

      <View style={styles.rucLookupSection}>
        <Text style={styles.formInputLabel}>RUC / C.I.</Text>
        <View style={styles.rucInputRow}>
          <View
            style={[
              styles.rucInputShell,
              rucLookup.status === 'success' && styles.rucInputShellSuccess,
              rucLookup.status === 'error' && styles.rucInputShellError,
            ]}
          >
            <TextInput
              style={styles.rucInput}
              placeholder=""
              placeholderTextColor={POS_COLORS.muted}
              value={clienteRuc}
              onChangeText={handleRucChange}
              onSubmitEditing={() => consultarRuc()}
              keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
              returnKeyType="search"
              autoCorrect={false}
              maxLength={10}
            />
            {clienteRuc !== '' ? (
              <TouchableOpacity
                accessibilityLabel="Limpiar RUC"
                hitSlop={6}
                style={styles.rucInlineClear}
                onPress={limpiarRuc}
              >
                <Text style={styles.rucInlineClearText}>✕</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            accessibilityLabel="Buscar contribuyente por RUC"
            disabled={rucLookup.status === 'loading'}
            style={[
              styles.rucSearchButton,
              rucLookup.status === 'loading' && styles.rucSearchButtonDisabled,
            ]}
            onPress={() => consultarRuc()}
          >
            {rucLookup.status === 'loading' ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.rucSearchButtonText}>Consultar</Text>
            )}
          </TouchableOpacity>
        </View>

        {rucLookup.status === 'success' && rucLookup.data ? (
          <View
            style={[
              styles.rucResultCard,
              rucLookup.data.estado !== 'ACTIVO' && styles.rucResultCardWarning,
            ]}
          >
            <View
              style={[
                styles.rucResultStatusIcon,
                rucLookup.data.estado !== 'ACTIVO' &&
                styles.rucResultStatusIconWarning,
              ]}
            >
              <Text style={styles.rucResultStatusIconText}>
                {rucLookup.data.estado === 'ACTIVO' ? '✓' : '!'}
              </Text>
            </View>
            <View style={styles.rucResultCopy}>
              <Text style={styles.rucResultEyebrow}>CONTRIBUYENTE ENCONTRADO</Text>
              <Text style={styles.rucResultName} numberOfLines={2}>
                {rucLookup.data.razonSocial}
              </Text>
              <Text style={styles.rucResultMeta}>
                {rucLookup.data.ruc} · {rucLookup.data.estado}
              </Text>
            </View>
            <TouchableOpacity style={styles.rucChangeButton} onPress={limpiarRuc}>
              <Text style={styles.rucChangeButtonText}>Cambiar</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {rucLookup.status === 'error' ? (
          <View style={styles.rucErrorCard}>
            <Text style={styles.rucErrorText}>{rucLookup.error}</Text>
            <TouchableOpacity onPress={limpiarRuc}>
              <Text style={styles.rucErrorAction}>Limpiar</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      <Text style={styles.formInputLabel}>Método de pago</Text>
      <View style={styles.paymentSelector}>
        {[
          ['efectivo', 'Efectivo'],
          ['tarjeta', 'Tarjeta'],
          ['transferencia', 'Transfer.'],
          ['qr', 'QR'],
        ].map(([value, label]) => (
          <TouchableOpacity
            key={value}
            style={[
              styles.paymentOption,
              metodoPago === value && styles.paymentOptionSelected,
            ]}
            onPress={() => setMetodoPago(value)}
          >
            <Text
              style={[
                styles.paymentOptionText,
                metodoPago === value && styles.paymentOptionTextSelected,
              ]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.formInputLabel}>Notas para cocina</Text>
      <TextInput
        style={[styles.formInput, styles.notesInput]}
        placeholder=""
        placeholderTextColor={POS_COLORS.muted}
        value={notas}
        onChangeText={setNotas}
        multiline={true}
        numberOfLines={3}
      />
    </View>
  );

  // ─── Pestañas y Opciones del Menú Lateral Doble Columna (Rediseñado) ────────
  const drawerTabs = [
    {
      id: 'servicios',
      label: 'Servicios',
      icon: APP_ICONS.todos,
      pill: 'Dashboard / POS',
      onPillPress: () => closeDrawer(),
      items: [
        {
          label: 'Terminal de Pedidos',
          onPress: () => closeDrawer(),
        },
        {
          label: 'Recargar Catálogo',
          onPress: () => {
            closeDrawer(cargarDatos);
          },
        },
        ...(ultimoComprobante
          ? [
            {
              label: 'Ver Último Ticket',
              onPress: () => {
                closeDrawer(() => setIsFacturasVisible(true));
              },
            },
          ]
          : []),
        {
          label: 'Limpiar Carrito Actual',
          onPress: () => {
            closeDrawer(() => setCarrito(carritoService.vaciar()));
          },
        },
      ],
    },
    ...(onSwitchView
      ? [
        {
          id: 'cocina',
          label: 'Cocina',
          icon: APP_ICONS.kitchen,
          pill: 'Pantalla de Cocina',
          onPillPress: () => {
            closeDrawer(onSwitchView);
          },
          items: [
            {
              label: 'Comandas Activas',
              onPress: () => {
                closeDrawer(onSwitchView);
              },
            },
          ],
        },
      ]
      : []),
    ...(onNavigateDelivery
      ? [
        {
          id: 'delivery',
          label: 'Delivery',
          icon: APP_ICONS.delivery,
          pill: 'Pantalla de Delivery',
          onPillPress: () => {
            closeDrawer(onNavigateDelivery);
          },
          items: [
            {
              label: 'Pedidos Listos para Envío',
              onPress: () => {
                closeDrawer(onNavigateDelivery);
              },
            },
          ],
        },
      ]
      : []),
    ...(esAdmin
      ? [
        ...(puedeVerBalance
          ? [
            {
              id: 'finanzas',
              label: 'Finanzas',
              icon: APP_ICONS.statistics,
              pill: 'Balance y Finanzas',
              onPillPress: () => {
                closeDrawer(() => {
                  setStatsInitialTab('estado_resultados');
                  setIsStatsVisible(true);
                });
              },
              items: [
                {
                  label: 'Métricas de Ventas',
                  onPress: () => {
                    closeDrawer(() => {
                      setStatsInitialTab('estado_resultados');
                      setIsStatsVisible(true);
                    });
                  },
                },
                {
                  label: 'Arqueo de Caja',
                  onPress: () => {
                    closeDrawer(() => {
                      setStatsInitialTab('arqueo_caja');
                      setIsStatsVisible(true);
                    });
                  },
                },
                {
                  label: 'Desglose de Cobros',
                  onPress: () => {
                    closeDrawer(() => {
                      setStatsInitialTab('ventas_productos');
                      setIsStatsVisible(true);
                    });
                  },
                },
              ],
            },
          ]
          : []),
        ...(puedeVerPersonal
          ? [
            {
              id: 'personal',
              label: 'Personal',
              icon: APP_ICONS.userDefault,
              pill: 'Gestión de Personal',
              onPillPress: () => {
                closeDrawer(() => {
                  setPersonalInitialOpenForm(false);
                  setIsPersonalVisible(true);
                });
              },
              items: [
                {
                  label: 'Plantel de Empleados',
                  onPress: () => {
                    closeDrawer(() => {
                      setPersonalInitialOpenForm(false);
                      setIsPersonalVisible(true);
                    });
                  },
                },
                {
                  label: 'Registrar Empleado',
                  onPress: () => {
                    closeDrawer(() => {
                      setPersonalInitialOpenForm(true);
                      setIsPersonalVisible(true);
                    });
                  },
                },
                ...(puedeVerPagos
                  ? [
                    {
                      label: 'Control de Salarios',
                      onPress: () => {
                        closeDrawer(() => {
                          setPagosInitialTab('salarios');
                          setPagosInitialModal(null);
                          setIsPagosVisible(true);
                        });
                      },
                    },
                  ]
                  : []),
              ],
            },
          ]
          : []),
        ...(puedeVerFacturacion || puedeVerPagos
          ? [
            {
              id: 'compras',
              label: puedeVerPagos ? 'Compras' : 'Facturas',
              icon: APP_ICONS.statistics,
              pill: puedeVerPagos ? 'Pagos y Proveedores' : 'Facturas y Comprobantes',
              onPillPress: () => {
                closeDrawer(() => {
                  if (puedeVerPagos) {
                    setPagosInitialTab('proveedores');
                    setPagosInitialModal(null);
                    setIsPagosVisible(true);
                  } else {
                    setIsFacturasVisible(true);
                  }
                });
              },
              items: [
                ...(puedeVerFacturacion
                  ? [
                    {
                      label: 'Facturas y Comprobantes',
                      onPress: () => {
                        closeDrawer(() => setIsFacturasVisible(true));
                      },
                    },
                  ]
                  : []),
                ...(puedeVerPagos
                  ? [
                    {
                      label: 'Directorio de Proveedores',
                      onPress: () => {
                        closeDrawer(() => {
                          setPagosInitialTab('proveedores');
                          setPagosInitialModal(null);
                          setIsPagosVisible(true);
                        });
                      },
                    },
                    {
                      label: 'Registro de Gastos',
                      onPress: () => {
                        closeDrawer(() => {
                          setPagosInitialTab('proveedores');
                          setPagosInitialModal('gasto');
                          setIsPagosVisible(true);
                        });
                      },
                    },
                  ]
                  : []),
              ],
            },
          ]
          : []),
        ...(puedeVerCms
          ? [
            {
              id: 'catalogo',
              label: 'Catálogo',
              icon: APP_ICONS.hamburguesa || APP_ICONS.todos,
              pill: 'CMS Menú y Precios',
              onPillPress: () => {
                closeDrawer(() => {
                  setCmsInitialTab('platos');
                  setIsCmsVisible(true);
                });
              },
              items: [
                {
                  label: 'Modificar Productos y Precios',
                  onPress: () => {
                    closeDrawer(() => {
                      setCmsInitialTab('platos');
                      setIsCmsVisible(true);
                    });
                  },
                },
                {
                  label: 'Administrar Categorías',
                  onPress: () => {
                    closeDrawer(() => {
                      setCmsInitialTab('categorias');
                      setIsCmsVisible(true);
                    });
                  },
                },
              ],
            },
          ]
          : []),
      ]
      : []),
    {
      id: 'cuenta',
      label: 'Cuenta',
      icon: APP_ICONS.admin,
      pill: esAdmin ? 'Mi Plan y Accesos' : 'Mi Cuenta',
      onPillPress: () => {
        if (esAdmin) {
          closeDrawer(() => setIsMiPlanVisible(true));
        }
      },
      infoRows: [
        ...(userProfile?.empresa?.nombre_fantasia
          ? [{ label: 'Local', value: userProfile.empresa.nombre_fantasia }]
          : []),
        { label: 'Sucursal', value: getSucursalName(userProfile?.sucursal_id) },
        { label: 'Correo', value: userProfile?.email || 'Sin correo' },
        { label: 'Plan', value: planActual.nombre },
      ],
      items: [
        ...(esAdmin
          ? [
            {
              label: 'Mi Plan y Usuarios',
              onPress: () => {
                closeDrawer(() => setIsMiPlanVisible(true));
              },
            },
            {
              label: 'Datos Fiscales y SIFEN',
              onPress: () => {
                closeDrawer(() => setIsEmpresaConfigVisible(true));
              },
            },
          ]
          : []),
      ],
      footerAction: {
        label: 'Cerrar Sesión',
        isDanger: true,
        onPress: () => {
          closeDrawer(handleLogout);
        },
      },
    },
  ];

  const currentDrawerTab =
    drawerTabs.find((t) => t.id === drawerActiveTab) || drawerTabs[0];

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={PRODUCT_CONFIG.branding.background} />

      {/* HEADER */}
      <View style={styles.header}>
        <View style={[styles.headerInner, { width: containerWidth }]}>
          <View style={styles.headerTitleBlock}>
            <View style={styles.headerLogoFrame}>
              <Image
                source={PRODUCT_CONFIG.logo}
                style={styles.headerLogo}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {userProfile?.empresa?.nombre_fantasia || PRODUCT_CONFIG.name}
            </Text>
            {!isMobile && (
              <>
                <View style={styles.brandDivider} />
                <Text style={styles.headerLocation} numberOfLines={1}>
                  {getSucursalName(userProfile?.sucursal_id)} · POS
                </Text>
              </>
            )}
          </View>
          <View style={styles.headerActions}>
            {!isMobile && (
              <View style={styles.headerUserBlock}>
                <View style={styles.onlineDot} />
                <Text style={styles.headerSubtitle}>
                  {userProfile?.nombre || 'Invitado'}
                </Text>
              </View>
            )}
            <TouchableOpacity
              style={styles.menuButton}
              onPress={openDrawer}
              activeOpacity={0.7}
            >
              <Text style={styles.menuButtonText}>Menú</Text>
              <Text style={styles.menuButtonIcon}>≡</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View
        style={[
          styles.discoveryBar,
          { width: containerWidth },
          !isMobile && styles.discoveryBarWide,
        ]}
      >
        {/* SEARCH BAR */}
        <View style={[styles.searchContainer, !isMobile && styles.searchContainerWide]}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar platos o bebidas..."
            placeholderTextColor={POS_COLORS.muted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery !== '' && (
            <TouchableOpacity
              style={styles.clearSearch}
              onPress={() => setSearchQuery('')}
            >
              <Text style={styles.clearSearchText}>✕</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* CATEGORY SELECTOR */}
        <View style={[styles.categorySection, !isMobile && styles.categorySectionWide]}>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={categorias}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.categoryList}
            renderItem={({ item }) => {
              const isSelected = selectedCategoryId === item.id;
              return (
                <TouchableOpacity
                  style={[
                    styles.categoryButton,
                    isSelected && styles.categoryButtonSelected,
                  ]}
                  activeOpacity={0.75}
                  onPress={() => setSelectedCategoryId(item.id)}
                >
                  <Image
                    source={getCategoryIcon(item.nombre)}
                    style={[
                      styles.categoryIcon,
                      isSelected && styles.categoryIconSelected,
                    ]}
                    resizeMode="contain"
                  />
                  <Text
                    style={[
                      styles.categoryText,
                      isSelected && styles.categoryTextSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {item.nombre}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>

      <View style={[styles.catalogHeader, { width: containerWidth }]}>
        <View>
          <Text style={styles.catalogTitle}>{selectedCategoryName}</Text>
        </View>
        <Text style={styles.catalogCount}>
          {loading
            ? 'Cargando…'
            : `${productosFiltrados.length} ${productosFiltrados.length === 1 ? 'producto' : 'productos'
            }`}
        </Text>
      </View>

      {/* STATUS BANNER */}
      {statusMessage.text !== '' && (
        <View
          style={[
            styles.statusBanner,
            { width: containerWidth },
            statusMessage.type === 'error'
              ? styles.statusBannerError
              : styles.statusBannerSuccess,
          ]}
        >
          <Text style={styles.statusBannerText}>{statusMessage.text}</Text>
        </View>
      )}

      {/* PRODUCTS LIST */}
      {loading ? (
        <ProductGridSkeleton
          containerWidth={containerWidth}
          cardWidth={cardWidth}
          cardHeight={cardHeight}
          imageSize={cardImageSize}
          columns={numColumns}
          gap={cardGap}
        />
      ) : (
        <FlatList
          key={`grid-cols-${numColumns}`}
          data={productosFiltrados}
          keyExtractor={(item) => item.id.toString()}
          numColumns={numColumns}
          contentContainerStyle={[
            styles.listContent,
            {
              width: containerWidth,
              paddingBottom:
                carrito.length > 0 ? (isTabletDevice ? 142 : 118) : 42,
            },
          ]}
          columnWrapperStyle={[styles.rowWrapper, { gap: cardGap, marginBottom: cardGap }]}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                {searchQuery !== ''
                  ? 'No se encontraron productos'
                  : 'No hay productos en esta categoría'}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isDisponible = item.disponible !== false;
            const cantidadEnCarrito = carritoService.getCantidad(carrito, item.id);

            return (
              <View
                style={[
                  styles.productCardShadow,
                  { width: cardWidth, height: cardHeight },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.nombre}, Gs. ${formatPrice(item.precio)}`}
                  accessibilityState={{
                    disabled: !isDisponible,
                    selected: cantidadEnCarrito > 0,
                  }}
                  style={({ hovered, pressed }) => [
                    styles.productCard,
                    cantidadEnCarrito > 0 && styles.productCardSelected,
                    hovered && isDisponible && styles.productCardHovered,
                    pressed && isDisponible && styles.productCardPressed,
                    !isDisponible && styles.productCardDisabled,
                  ]}
                  onPress={() => {
                    if (!isDisponible) {
                      showStatus(`"${item.nombre}" está agotado en cocina`, 'error');
                      return;
                    }
                    handleSeleccionarProductoCatalogo(item);
                  }}
                >
                  {/* Fotografía del producto */}
                  <View
                    style={[
                      styles.imageThumbnailWrapper,
                      {
                        width: cardImageSize,
                        height: cardImageSize,
                      },
                    ]}
                  >
                    <Image
                      source={getProductImage(item)}
                      style={styles.productImage}
                      resizeMode="cover"
                    />
                  </View>

                  {/* Información del producto */}
                  <View style={styles.cardTextContainer}>
                    <Text
                      style={[
                        styles.productName,
                        {
                          fontSize: cardTitleSize,
                          lineHeight: cardTitleLineHeight,
                        },
                      ]}
                      numberOfLines={3}
                    >
                      {item.nombre}
                    </Text>
                    <View style={styles.cardPriceRow}>
                      <Text
                        style={[
                          styles.productPrice,
                          {
                            fontSize: cardPriceSize,
                          },
                        ]}
                      >
                        Gs. {formatPrice(item.precio)}
                      </Text>
                      {isDisponible && (
                        <View
                          style={[
                            styles.cardAddButton,
                            cantidadEnCarrito > 0 && styles.cardAddButtonActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.cardAddButtonText,
                              cantidadEnCarrito > 0 && styles.cardAddButtonTextActive,
                            ]}
                          >
                            {cantidadEnCarrito > 0 ? `✓ ${cantidadEnCarrito}` : '+'}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  {/* Overlay si está agotado */}
                  {!isDisponible && (
                    <View style={styles.agotadoOverlay}>
                      <View style={styles.badgeAgotado}>
                        <Text style={styles.badgeAgotadoText}>AGOTADO</Text>
                      </View>
                    </View>
                  )}

                </Pressable>

                {cantidadEnCarrito > 0 && isDisponible && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Eliminar ${item.nombre} del pedido`}
                    activeOpacity={0.72}
                    hitSlop={4}
                    style={styles.productDeleteButton}
                    onPress={() => eliminarProducto(item.id)}
                  >
                    <View style={styles.trashIcon}>
                      <View style={styles.trashIconLid} />
                      <View style={styles.trashIconHandle} />
                      <View style={styles.trashIconBody}>
                        <View style={styles.trashIconLine} />
                        <View style={styles.trashIconLine} />
                      </View>
                    </View>
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
        />
      )}

      {/* FLOATING CART BUTTON */}
      {carrito.length > 0 && (
        <View
          style={[
            styles.floatingCartContainer,
            {
              width: floatingCartWidth,
              bottom: floatingCartBottom,
            },
          ]}
        >
          <TouchableOpacity
            style={styles.floatingCartButton}
            activeOpacity={0.9}
            onPress={() => setIsCartVisible(true)}
          >
            <View style={styles.cartItemsCountBadge}>
              <Text style={styles.cartItemsCountText}>{totalCantidad}</Text>
            </View>
            <View style={styles.floatingCartCopy}>
              <Text style={styles.floatingCartEyebrow}>PEDIDO ACTUAL</Text>
              <Text style={styles.floatingCartText}>
                Revisar {totalCantidad === 1 ? 'producto' : 'productos'}
              </Text>
            </View>
            <View style={styles.floatingCartAmount}>
              <Text style={styles.floatingCartTotal}>
                Gs. {formatPrice(totalPrecio)}
              </Text>
              <Text style={styles.floatingCartArrow}>→</Text>
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* ── MODAL RÁPIDO DE PERSONALIZACIÓN DE PIZZA (2 SABORES + BORDE) ─── */}
      <Modal
        visible={pizzaModalProducto !== null}
        animationType="fade"
        transparent={true}
        onRequestClose={cerrarModalPizza}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={cerrarModalPizza}
        >
          <TouchableOpacity
            style={styles.pizzaModalContainer}
            activeOpacity={1}
            onPress={(e) => e?.stopPropagation?.()}
          >
            {(() => {
              const precio1 = Number(pizzaModalProducto?.precio || 0);
              const precio2 = pizzaSegundaMitad
                ? Number(pizzaSegundaMitad?.precio || 0)
                : 0;
              const precioBaseMayor = Math.max(precio1, precio2);

              const adicionalBorde1 = Number(
                pizzaModalProducto?.precio_borde_relleno || 10000
              );
              const adicionalBorde2 = pizzaSegundaMitad
                ? Number(pizzaSegundaMitad?.precio_borde_relleno || 10000)
                : 0;
              const adicionalBorde = Math.max(adicionalBorde1, adicionalBorde2);
              const precioFinalPizza =
                precioBaseMayor + (pizzaConBorde ? adicionalBorde : 0);

              const sabor1Corto = carritoService.limpiarNombreSabor(
                pizzaModalProducto?.nombre || ''
              );
              const sabor2Corto = pizzaSegundaMitad
                ? carritoService.limpiarNombreSabor(pizzaSegundaMitad.nombre)
                : null;

              const otrasPizzasDisponibles = productos.filter((p) => {
                if (!p || p.disponible === false) return false;
                if (String(p.id) === String(pizzaModalProducto?.id)) return false;
                const saborP = carritoService
                  .limpiarNombreSabor(p.nombre || '')
                  .toLowerCase();
                if (saborP && saborP === sabor1Corto.toLowerCase()) return false;
                return (
                  p.permite_borde_relleno ||
                  productService.esProductoPizza(p, categorias)
                );
              });

              const resumenNombre = pizzaSegundaMitad
                ? `Pizza Mitad ${sabor1Corto} + Mitad ${sabor2Corto}`
                : pizzaModalProducto?.nombre || '';

              return (
                <>
                  <View style={styles.pizzaModalHeader}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.pizzaModalTitle} numberOfLines={2}>
                        {resumenNombre}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.closeModalButton}
                      onPress={cerrarModalPizza}
                    >
                      <Text style={styles.closeModalButtonText}>✕</Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView
                    style={styles.pizzaModalScroll}
                    contentContainerStyle={styles.pizzaOptionsBody}
                    showsVerticalScrollIndicator={false}
                  >
                    {/* SECCIÓN 1: CARRUSEL HORIZONTAL DE SEGUNDO SABOR (MITAD Y MITAD) */}
                    <View style={styles.pizzaSectionBlock}>
                      <View style={styles.pizzaSectionHeaderRow}>
                        <Text style={styles.pizzaSectionLabel}>
                          1. ¿AGREGAR SEGUNDO SABOR? · OPCIONAL
                        </Text>
                        {pizzaSegundaMitad ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <TouchableOpacity
                              accessibilityRole="button"
                              accessibilityLabel="Quitar segundo sabor"
                              style={styles.clearSecondFlavorIconBtn}
                              onPress={() => setPizzaSegundaMitad(null)}
                            >
                              <View style={styles.trashIcon}>
                                <View style={styles.trashIconLid} />
                                <View style={styles.trashIconHandle} />
                                <View style={styles.trashIconBody}>
                                  <View style={styles.trashIconLine} />
                                  <View style={styles.trashIconLine} />
                                </View>
                              </View>
                            </TouchableOpacity>
                          </View>
                        ) : null}
                      </View>

                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.secondFlavorCarousel}
                      >
                        {/* Carrusel de otras pizzas disponibles para 2da mitad (sin repetir la seleccionada) */}
                        {otrasPizzasDisponibles.map((otraPizza) => {
                          const isSelected =
                            pizzaSegundaMitad?.id === otraPizza.id;
                          const saborCorto = carritoService.limpiarNombreSabor(
                            otraPizza.nombre
                          );
                          return (
                            <TouchableOpacity
                              key={otraPizza.id}
                              style={[
                                styles.carouselFlavorCard,
                                isSelected && styles.carouselFlavorCardActive,
                              ]}
                              activeOpacity={0.85}
                              onPress={() =>
                                setPizzaSegundaMitad(
                                  isSelected ? null : otraPizza
                                )
                              }
                            >
                              <Image
                                source={getProductImage(otraPizza)}
                                style={styles.carouselFlavorImage}
                                resizeMode="cover"
                              />
                              <View style={styles.carouselFlavorInfo}>
                                <Text
                                  style={[
                                    styles.carouselFlavorTitle,
                                    isSelected &&
                                    styles.carouselFlavorTitleActive,
                                  ]}
                                  numberOfLines={2}
                                >
                                  {saborCorto}
                                </Text>
                                <Text
                                  style={[
                                    styles.carouselFlavorPrice,
                                    isSelected &&
                                    styles.carouselFlavorPriceActive,
                                  ]}
                                >
                                  Gs. {formatPrice(otraPizza.precio)}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    </View>

                    {/* SECCIÓN 2: TIPO DE BORDE (EN FILA HORIZONTAL) */}
                    <View style={styles.pizzaSectionBlock}>
                      <Text style={styles.pizzaSectionLabel}>
                        2. ELEGIR TIPO DE BORDE
                      </Text>

                      <View
                        style={[
                          styles.pizzaCrustRow,
                          isMobile && styles.pizzaCrustRowMobile,
                        ]}
                      >
                        {/* Opción A: Borde Normal */}
                        <TouchableOpacity
                          style={[
                            styles.pizzaOptionCard,
                            !isMobile && styles.pizzaOptionCardHorizontal,
                            !pizzaConBorde && styles.pizzaOptionCardStuffed,
                          ]}
                          activeOpacity={0.85}
                          onPress={() => setPizzaConBorde(false)}
                        >
                          <View style={styles.pizzaOptionCopy}>
                            <Text
                              style={[
                                styles.pizzaOptionTitle,
                                !pizzaConBorde && styles.pizzaOptionTitleStuffed,
                              ]}
                            >
                              Borde normal
                            </Text>
                            <Text style={styles.pizzaOptionDesc}>
                              Masa Clásica Tradicional
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.pizzaOptionPricePill,
                              !pizzaConBorde &&
                              styles.pizzaOptionPricePillStuffed,
                            ]}
                          >
                            <Text
                              style={[
                                styles.pizzaOptionPriceText,
                                !pizzaConBorde &&
                                styles.pizzaOptionPriceTextStuffed,
                              ]}
                            >
                              Gs. {formatPrice(precioBaseMayor)}
                            </Text>
                          </View>
                        </TouchableOpacity>

                        {/* Opción B: Con Borde Relleno de Catupiry */}
                        <TouchableOpacity
                          style={[
                            styles.pizzaOptionCard,
                            !isMobile && styles.pizzaOptionCardHorizontal,
                            pizzaConBorde && styles.pizzaOptionCardStuffed,
                          ]}
                          activeOpacity={0.85}
                          onPress={() => setPizzaConBorde(true)}
                        >
                          <View style={styles.pizzaOptionCopy}>
                            <Text
                              style={[
                                styles.pizzaOptionTitle,
                                pizzaConBorde && styles.pizzaOptionTitleStuffed,
                              ]}
                            >
                              Borde Relleno
                            </Text>
                            <Text style={styles.pizzaOptionDescStuffed}>
                              Masa Con Relleno de Katupiry
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.pizzaOptionPricePill,
                              pizzaConBorde &&
                              styles.pizzaOptionPricePillStuffed,
                            ]}
                          >
                            <Text
                              style={[
                                styles.pizzaOptionPriceText,
                                pizzaConBorde &&
                                styles.pizzaOptionPriceTextStuffed,
                              ]}
                            >
                              Gs. {formatPrice(precioBaseMayor + adicionalBorde)}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </ScrollView>

                  {/* PIE HORIZONTAL DEL MODAL DE PIZZA */}
                  <View
                    style={[
                      styles.pizzaModalFooter,
                      !isMobile && styles.pizzaModalFooterWide,
                    ]}
                  >
                    <TouchableOpacity
                      style={[
                        styles.pizzaConfirmButton,
                        !isMobile && styles.pizzaConfirmButtonWide,
                      ]}
                      activeOpacity={0.9}
                      onPress={confirmarAgregarPizzaPersonalizada}
                    >
                      <Text style={styles.pizzaConfirmButtonText}>
                        Agregar al Pedido
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              );
            })()}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ── CART MODAL ─────────────────────────────────────────────────────── */}
      <Modal
        visible={isCartVisible && carrito.length > 0}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIsCartVisible(false)}
      >
        <TouchableOpacity
          style={[styles.modalOverlay, isShortHeight && styles.modalOverlayCompact]}
          activeOpacity={1}
          onPress={() => setIsCartVisible(false)}
        >
          <TouchableOpacity
            style={[
              styles.modalContainer,
              isMobile && styles.modalContainerMobile,
              isShortHeight && styles.modalContainerCompact,
            ]}
            activeOpacity={1}
            onPress={(e) => e?.stopPropagation?.()}
          >
            <View
              style={[
                styles.modalHeader,
                isMobile && styles.modalHeaderMobile,
                isShortHeight && styles.modalHeaderCompact,
              ]}
            >
              <View>
                <Text style={styles.modalTitle}>Pedido actual</Text>
              </View>
              <TouchableOpacity
                style={styles.closeModalButton}
                onPress={() => setIsCartVisible(false)}
              >
                <Text style={styles.closeModalButtonText}>✕</Text>
              </TouchableOpacity>
            </View>

            {isMobile ? (
              <FlatList
                style={styles.modalMobileList}
                data={carrito}
                keyExtractor={(item) => carritoService.getItemKey(item.producto)}
                contentContainerStyle={styles.modalListContent}
                renderItem={renderCartItem}
                ListFooterComponent={renderOrderForm()}
                keyboardShouldPersistTaps="handled"
              />
            ) : (
              <View style={styles.modalBodyWide}>
                <View style={styles.modalProductsPane}>
                  <View style={styles.paneHeadingRow}>
                    <Text style={styles.paneHeading}>Productos</Text>
                  </View>
                  <FlatList
                    data={carrito}
                    keyExtractor={(item) => carritoService.getItemKey(item.producto)}
                    contentContainerStyle={styles.modalProductsList}
                    renderItem={renderCartItem}
                    showsVerticalScrollIndicator={false}
                  />
                </View>
                <ScrollView
                  style={styles.modalFormPane}
                  contentContainerStyle={styles.modalFormPaneContent}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {renderOrderForm()}
                </ScrollView>
              </View>
            )}

            <View
              style={[
                styles.modalFooter,
                isMobile && styles.modalFooterMobile,
                isShortHeight && !isMobile && styles.modalFooterCompact,
              ]}
            >
              <View style={[styles.modalTotalRow, isMobile && styles.modalTotalRowMobile]}>
                <View>
                  <Text style={styles.modalTotalLabel}>TOTAL A PAGAR</Text>
                </View>
                <Text style={styles.modalTotalValue}>
                  Gs. {formatPrice(totalPrecio)}
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.checkoutButton,
                  isMobile && styles.checkoutButtonMobile,
                  savingOrder && styles.checkoutButtonDisabled,
                ]}
                disabled={savingOrder}
                onPress={guardarPedido}
              >
                {savingOrder ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.checkoutButtonText}>
                    Confirmar y Enviar Pedido
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ── REDESIGNED DUAL-COLUMN DRAWER (Despliegue lateral de derecha a izquierda) ─────────────── */}
      <Modal
        visible={isDrawerVisible}
        animationType="none"
        transparent={true}
        onRequestClose={() => closeDrawer()}
      >
        <View style={styles.drawerOverlay}>
          {/* Backdrop con fade animado */}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: 'rgba(15, 23, 42, 0.45)', opacity: drawerBackdropAnim },
            ]}
          >
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              onPress={() => closeDrawer()}
            />
          </Animated.View>

          {/* Panel Drawer con animación suave de derecha a izquierda */}
          <Animated.View
            style={[
              styles.dualDrawerContainer,
              isMobile && styles.dualDrawerContainerMobile,
              { transform: [{ translateX: drawerSlideAnim }] },
            ]}
          >
            <View style={styles.dualDrawerInner}>
              {/* COLUMNA 1: RAIL LATERAL OSCURO (NAVY) */}
              <View style={[styles.railColumn, isMobile && styles.railColumnMobile]}>
                <ScrollView
                  style={styles.railScroll}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={[
                    styles.railScrollContent,
                    isMobile && styles.railScrollContentMobile,
                  ]}
                >
                  {drawerTabs.map((tab) => {
                    const isSelected = currentDrawerTab.id === tab.id;
                    return (
                      <TouchableOpacity
                        key={tab.id}
                        style={[
                          styles.railTabItem,
                          isMobile && styles.railTabItemMobile,
                          isSelected && styles.railTabItemSelected,
                        ]}
                        onPress={() => setDrawerActiveTab(tab.id)}
                        activeOpacity={0.8}
                      >
                        <Image
                          source={tab.icon}
                          style={[
                            styles.railTabIcon,
                            isMobile && styles.railTabIconMobile,
                            {
                              tintColor: isSelected
                                ? POS_COLORS.primary
                                : POS_COLORS.muted,
                            },
                          ]}
                          resizeMode="contain"
                        />
                        <Text
                          style={[
                            styles.railTabLabel,
                            isMobile && styles.railTabLabelMobile,
                            isSelected && styles.railTabLabelSelected,
                          ]}
                          numberOfLines={1}
                        >
                          {tab.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* COLUMNA 2: PANEL DE SUBMENÚ (LILAC / LAVENDER) */}
              <View style={[styles.submenuColumn, isMobile && styles.submenuColumnMobile]}>
                {/* Botón cerrar sutil */}
                <View style={styles.submenuHeaderRow}>
                  <TouchableOpacity
                    style={styles.submenuCloseBtn}
                    onPress={() => closeDrawer()}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.submenuCloseText}>✕</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView
                  style={styles.submenuScroll}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.submenuScrollContent}
                >
                  {/* PILL PRINCIPAL DESTACADO (Tipo "Dashboard" en la referencia) */}
                  <TouchableOpacity
                    style={[
                      styles.submenuMainPill,
                      isMobile && styles.submenuMainPillMobile,
                    ]}
                    onPress={currentDrawerTab.onPillPress}
                    activeOpacity={0.85}
                  >
                    <Text
                      style={[
                        styles.submenuMainPillText,
                        isMobile && styles.submenuMainPillTextMobile,
                      ]}
                    >
                      {currentDrawerTab.pill}
                    </Text>
                    {currentDrawerTab.pillSubtitle && (
                      <Text style={styles.submenuMainPillSub}>
                        {currentDrawerTab.pillSubtitle}
                      </Text>
                    )}
                  </TouchableOpacity>

                  {/* LISTA DE ENLACES / ACCIONES */}
                  {currentDrawerTab.items && currentDrawerTab.items.length > 0 ? (
                    <View style={styles.submenuLinksList}>
                      {currentDrawerTab.items.map((sub, idx) => (
                        <TouchableOpacity
                          key={idx}
                          style={[
                            styles.submenuLinkItem,
                            isMobile && styles.submenuLinkItemMobile,
                            sub.isDanger && styles.submenuLinkItemDanger,
                          ]}
                          onPress={sub.onPress}
                          activeOpacity={0.65}
                        >
                          <Text
                            style={[
                              styles.submenuLinkText,
                              isMobile && styles.submenuLinkTextMobile,
                              sub.isDanger && styles.submenuLinkDanger,
                            ]}
                          >
                            {sub.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  ) : null}
                </ScrollView>

                {/* BLOQUE INFERIOR: INFORMACIÓN DE CUENTA + ACCIÓN FIJA (Cerrar Sesión) */}
                {(currentDrawerTab.infoRows && currentDrawerTab.infoRows.length > 0) ||
                  currentDrawerTab.footerAction ? (
                  <View style={styles.submenuFooter}>
                    {currentDrawerTab.infoRows && currentDrawerTab.infoRows.length > 0 ? (
                      <View style={styles.submenuInfoCard}>
                        {currentDrawerTab.infoRows.map((info, idx) => (
                          <View
                            key={idx}
                            style={[
                              styles.submenuInfoRow,
                              idx < currentDrawerTab.infoRows.length - 1 &&
                              styles.submenuInfoRowBorder,
                            ]}
                          >
                            <Text style={styles.submenuInfoLabel}>{info.label}</Text>
                            <Text style={styles.submenuInfoValue} numberOfLines={1}>
                              {info.value}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    {currentDrawerTab.footerAction ? (
                      <TouchableOpacity
                        style={[
                          styles.submenuLinkItem,
                          isMobile && styles.submenuLinkItemMobile,
                          currentDrawerTab.footerAction.isDanger &&
                          styles.submenuLinkItemDanger,
                          styles.submenuFooterBtn,
                        ]}
                        onPress={currentDrawerTab.footerAction.onPress}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.submenuLinkText,
                            isMobile && styles.submenuLinkTextMobile,
                            currentDrawerTab.footerAction.isDanger &&
                            styles.submenuLinkDanger,
                          ]}
                        >
                          {currentDrawerTab.footerAction.label}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
          </Animated.View>
        </View>
      </Modal>

      {/* ── BALANCE Y FINANZAS MODAL (Admin) ───────────────────────── */}
      <Modal
        visible={isStatsVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setIsStatsVisible(false)}
      >
        <BalanceScreen
          userProfile={userProfile}
          initialTab={statsInitialTab}
          onClose={() => setIsStatsVisible(false)}
        />
      </Modal>

      {/* ── CONFIRM DELETE DIALOG ───────────────────────────────────────────── */}
      <Modal
        visible={pedidoAEliminar !== null}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPedidoAEliminar(null)}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmBox}>
            <Text style={styles.confirmEmoji}>⚠️</Text>
            <Text style={styles.confirmTitle}>¿Eliminar este pedido?</Text>
            <Text style={styles.confirmText}>
              Esta acción es permanente. Se descontará del historial de ventas de
              este mes y desaparecerá de la cocina.
            </Text>
            <View style={styles.confirmButtons}>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnCancel]}
                onPress={() => setPedidoAEliminar(null)}
              >
                <Text style={styles.confirmBtnCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnDelete]}
                onPress={() => handleEliminarPedido(pedidoAEliminar)}
              >
                <Text style={styles.confirmBtnDeleteText}>Sí, Eliminar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── PERSONAL SCREEN MODAL (Admin) ───────────────────────────────────── */}
      <Modal
        visible={isPersonalVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => {
          setIsPersonalVisible(false);
          setPersonalInitialOpenForm(false);
        }}
      >
        <PersonalScreen
          userProfile={userProfile}
          initialOpenForm={personalInitialOpenForm}
          onClose={() => {
            setIsPersonalVisible(false);
            setPersonalInitialOpenForm(false);
          }}
        />
      </Modal>

      {/* ── PAGOS & PROVEEDORES SCREEN MODAL (Admin) ────────────────────────── */}
      <Modal
        visible={isPagosVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => {
          setIsPagosVisible(false);
          setPagosInitialModal(null);
        }}
      >
        <PagosScreen
          userProfile={userProfile}
          initialTab={pagosInitialTab}
          initialModal={pagosInitialModal}
          onClose={() => {
            setIsPagosVisible(false);
            setPagosInitialModal(null);
          }}
        />
      </Modal>

      {/* ── FACTURAS SCREEN MODAL (Admin) ────────────────────────── */}
      <Modal
        visible={isFacturasVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setIsFacturasVisible(false)}
      >
        <FacturasScreen
          userProfile={userProfile}
          onClose={() => setIsFacturasVisible(false)}
        />
      </Modal>

      {/* ── MENU CMS SCREEN MODAL (Admin) ────────────────────────── */}
      <Modal
        visible={isCmsVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => {
          setIsCmsVisible(false);
          cargarDatos();
        }}
      >
        <MenuCmsScreen
          userProfile={userProfile}
          initialTab={cmsInitialTab}
          onClose={() => {
            setIsCmsVisible(false);
            cargarDatos();
          }}
        />
      </Modal>

      {/* ── MI PLAN Y ACCESOS MODAL (Admin - Solo Lectura) ─────────────── */}
      <Modal
        visible={isMiPlanVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setIsMiPlanVisible(false)}
      >
        <MiPlanScreen
          userProfile={userProfile}
          onClose={() => setIsMiPlanVisible(false)}
        />
      </Modal>

      {/* ── DATOS FISCALES Y SIFEN MODAL (Admin) ───────────────────────── */}
      <Modal
        visible={isEmpresaConfigVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setIsEmpresaConfigVisible(false)}
      >
        <EmpresaConfigScreen
          userProfile={userProfile}
          onClose={() => setIsEmpresaConfigVisible(false)}
          onEmpresaUpdated={onEmpresaUpdated}
        />
      </Modal>

      {/* ── TICKET / FACTURA VISOR MODAL (Al registrar un pedido) ────────────────── */}
      <TicketFacturaModal
        visible={!!ultimoComprobante}
        onClose={() => setUltimoComprobante(null)}
        factura={ultimoComprobante?.factura}
        items={ultimoComprobante?.items}
        sucursalNombre={getSucursalName(userProfile?.sucursal_id)}
        empresaData={userProfile?.empresa}
        onFacturaUpdated={(actualizada) =>
          setUltimoComprobante((prev) =>
            prev ? { ...prev, factura: { ...prev.factura, ...actualizada } } : prev
          )
        }
      />
    </SafeAreaView>
  );
}

// ─── Estilos ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: POS_COLORS.canvas,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  header: {
    width: '100%',
    backgroundColor: PRODUCT_CONFIG.branding.primaryDark,
    backgroundImage: 'linear-gradient(110deg, #07130D 0%, #183B2A 58%, #244B35 100%)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.10)',
    shadowColor: '#07130D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 7,
    zIndex: 10,
  },
  headerInner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 66,
    paddingVertical: 8,
    alignSelf: 'center',
  },
  headerTitleBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerLogoFrame: {
    width: 52,
    height: 34,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  headerLogo: {
    width: '100%',
    height: '100%',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BODY,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    letterSpacing: -0.7,
    flexShrink: 1,
  },
  brandDivider: {
    width: 1,
    height: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
  },
  headerSubtitle: {
    fontFamily: FONT_BODY,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    color: '#F4F8F5',
  },
  headerUserBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 8,
    paddingVertical: 8,
    marginRight: 10,
  },
  onlineDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#7DC496',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  headerLocation: {
    color: 'rgba(232, 242, 235, 0.68)',
    fontFamily: FONT_BODY,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerActionButton: {
    paddingVertical: SPACING.sm - 2,
    paddingHorizontal: SPACING.sm,
    borderRadius: BORDER_RADIUS.sm,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginLeft: 6,
    justifyContent: 'center',
    alignItems: 'center',
    height: 38,
  },
  headerActionText: {
    fontSize: 14,
  },
  logoutButton: {
    borderColor: COLORS.danger,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
  },
  logoutButtonText: {
    color: COLORS.danger,
    fontWeight: '700',
    fontSize: 13,
  },
  menuButton: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.11)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
    height: 40,
  },
  menuButtonText: {
    color: '#FFFFFF',
    fontFamily: FONT_BODY,
    fontWeight: '700',
    fontSize: 14,
  },
  menuButtonIcon: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '500',
  },
  discoveryBar: {
    alignSelf: 'center',
  },
  discoveryBarWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    marginTop: 10,
    marginBottom: 8,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    backgroundColor: POS_COLORS.surfaceStrong,
    shadowColor: '#17221B',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 2,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: POS_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    paddingHorizontal: 13,
    marginTop: 10,
    marginBottom: 8,
    alignSelf: 'center',
  },
  searchContainerWide: {
    width: 300,
    marginTop: 0,
    marginBottom: 0,
  },
  searchIcon: {
    color: POS_COLORS.muted,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '500',
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    height: 42,
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 15,
  },
  clearSearch: {
    padding: SPACING.xs,
  },
  clearSearchText: {
    color: POS_COLORS.muted,
    fontSize: 16,
  },
  categorySection: {
    alignSelf: 'center',
    width: '100%',
    minHeight: 40,
    marginBottom: 8,
  },
  categorySectionWide: {
    flex: 1,
    marginBottom: 0,
  },
  categoryList: {
    gap: 8,
    paddingRight: 2,
  },
  categoryButton: {
    minWidth: 0,
    height: 38,
    paddingHorizontal: 13,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  categoryButtonSelected: {
    backgroundColor: POS_COLORS.primarySoft,
    borderColor: '#C7DDCE',
  },
  categoryIcon: {
    width: 18,
    height: 18,
    tintColor: POS_COLORS.muted,
  },
  categoryIconSelected: {
    tintColor: POS_COLORS.primary,
  },
  categoryText: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 13,
    fontWeight: '700',
  },
  categoryTextSelected: {
    color: POS_COLORS.primaryDark,
    fontWeight: '800',
  },
  catalogHeader: {
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 2,
    marginBottom: 10,
  },
  catalogTitle: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  catalogCount: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 12,
    fontWeight: '700',
    paddingBottom: 3,
  },
  statusBanner: {
    marginBottom: SPACING.sm,
    padding: SPACING.sm,
    borderRadius: BORDER_RADIUS.sm,
    alignItems: 'center',
    alignSelf: 'center',
  },
  statusBannerSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderWidth: 1,
    borderColor: COLORS.success,
  },
  statusBannerError: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: COLORS.danger,
  },
  statusBannerText: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
  },
  listContent: {
    paddingTop: 0,
    paddingBottom: 96,
    alignSelf: 'center',
  },
  rowWrapper: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  // ─── Tarjetas de producto optimizadas para POS ───────────────────────────────
  productCardShadow: {
    borderRadius: 14,
    backgroundColor: POS_COLORS.surfaceStrong,
    shadowColor: '#17221B',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.09,
    shadowRadius: 16,
    elevation: 3,
  },
  productCard: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
    padding: 13,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'flex-start',
    borderWidth: 1,
    borderColor: '#D9E1DB',
    backgroundColor: POS_COLORS.surfaceStrong,
    ...(Platform.OS === 'web'
      ? {
          cursor: 'pointer',
          transitionProperty: 'transform, box-shadow, border-color',
          transitionDuration: '180ms',
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : {}),
  },
  productCardSelected: {
    borderWidth: 2,
    borderColor: POS_COLORS.primary,
    backgroundColor: POS_COLORS.surfaceStrong,
    transform: [{ scale: 1.012 }],
  },
  productCardHovered: {
    borderColor: POS_COLORS.primary,
    transform: [{ scale: 1.028 }, { translateY: -2 }],
    shadowColor: '#17221B',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 6,
  },
  productCardPressed: {
    opacity: 0.95,
    transform: [{ scale: 0.978 }],
  },
  productCardDisabled: {
    opacity: 0.55,
  },
  cardTextContainer: {
    flex: 1,
    height: '100%',
    justifyContent: 'space-between',
    maxWidth: '66%',
    zIndex: 2,
  },
  productName: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  productPrice: {
    color: POS_COLORS.primaryDark,
    fontFamily: FONT_BODY,
    fontWeight: '700',
    letterSpacing: 0,
  },
  cardPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  cardAddButton: {
    width: 27,
    height: 27,
    borderRadius: 14,
    backgroundColor: POS_COLORS.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: POS_COLORS.primarySoft,
  },
  cardAddButtonActive: {
    width: 43,
    paddingHorizontal: 6,
    backgroundColor: POS_COLORS.primary,
    borderColor: POS_COLORS.primary,
  },
  cardAddButtonText: {
    color: POS_COLORS.primaryDark,
    fontFamily: FONT_BODY,
    fontSize: 20,
    lineHeight: 22,
    fontWeight: '400',
    marginTop: -1,
  },
  cardAddButtonTextActive: {
    color: '#FFFFFF',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '800',
    marginTop: 0,
  },
  productDeleteButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 12,
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#EFC9CD',
    shadowColor: '#7F1D1D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  trashIcon: {
    width: 14,
    height: 16,
    alignItems: 'center',
  },
  trashIconLid: {
    position: 'absolute',
    top: 3,
    width: 14,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#B33A45',
  },
  trashIconHandle: {
    position: 'absolute',
    top: 0,
    width: 6,
    height: 4,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderColor: '#B33A45',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  trashIconBody: {
    position: 'absolute',
    top: 6,
    width: 11,
    height: 10,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderColor: '#B33A45',
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 2,
    paddingTop: 2,
  },
  trashIconLine: {
    width: 1,
    height: 5,
    borderRadius: 1,
    backgroundColor: '#B33A45',
  },
  imageThumbnailWrapper: {
    position: 'absolute',
    right: -9,
    bottom: -7,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: POS_COLORS.line,
    transform: [{ rotate: '4deg' }],
    borderWidth: 2,
    borderColor: POS_COLORS.surfaceStrong,
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  agotadoOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  badgeAgotado: {
    backgroundColor: COLORS.danger,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeAgotadoText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xl,
  },
  emptyText: {
    ...TYPOGRAPHY.bodyMuted,
    textAlign: 'center',
  },
  floatingCartContainer: {
    position: Platform.OS === 'web' ? 'fixed' : 'absolute',
    alignSelf: 'center',
    ...(Platform.OS === 'web'
      ? { left: 0, right: 0, marginHorizontal: 'auto' }
      : {}),
    zIndex: 100,
    paddingHorizontal: 0,
    elevation: 30,
  },
  floatingCartButton: {
    backgroundColor: PRODUCT_CONFIG.branding.primaryDark,
    backgroundImage: 'linear-gradient(100deg, #183B2A 0%, #244B35 100%)',
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 68,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.13)',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
  },
  cartItemsCountBadge: {
    backgroundColor: PRODUCT_CONFIG.branding.primaryBright,
    borderRadius: 10,
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cartItemsCountText: {
    color: '#FFFFFF',
    fontFamily: FONT_BODY,
    fontWeight: '800',
    fontSize: 14,
  },
  floatingCartCopy: {
    flex: 1,
    marginLeft: 12,
  },
  floatingCartEyebrow: {
    color: '#A7A098',
    fontFamily: FONT_BODY,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 2,
  },
  floatingCartText: {
    fontFamily: FONT_BODY,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  floatingCartAmount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  floatingCartTotal: {
    fontFamily: FONT_BODY,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  floatingCartArrow: {
    color: POS_COLORS.primary,
    fontSize: 22,
    fontWeight: '400',
  },
  // Cart Modal (Centrado en pantalla y colores en coherencia con CajeroScreen)
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 13, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalOverlayCompact: {
    padding: 8,
  },
  modalContainer: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    maxHeight: '88%',
    width: '100%',
    maxWidth: 960,
    flexShrink: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.34,
    shadowRadius: 34,
    elevation: 20,
  },
  modalContainerMobile: {
    maxHeight: '92%',
    borderRadius: 20,
  },
  modalContainerCompact: {
    height: '96%',
    maxHeight: '96%',
    borderRadius: 16,
  },
  modalHeader: {
    flexShrink: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 26,
    paddingVertical: 19,
    borderBottomWidth: 1,
    borderBottomColor: POS_COLORS.line,
    backgroundColor: POS_COLORS.surfaceStrong,
  },
  modalHeaderMobile: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalHeaderCompact: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  modalTitle: {
    color: POS_COLORS.ink,
    fontWeight: '900',
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: -0.7,
  },
  modalEyebrow: {
    color: POS_COLORS.primary,
    fontFamily: FONT_BODY,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '900',
    letterSpacing: 1.35,
    marginBottom: 3,
  },
  modalSubtitle: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    marginTop: 3,
  },
  closeModalButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeModalButtonText: {
    color: POS_COLORS.muted,
    fontSize: 16,
    fontWeight: '700',
  },
  modalMobileList: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 0,
  },
  modalListContent: {
    padding: 14,
    paddingBottom: 24,
  },
  modalBodyWide: {
    flex: 1,
    flexShrink: 1,
    minHeight: 0,
    flexDirection: 'row',
    backgroundColor: POS_COLORS.canvas,
    overflow: 'hidden',
  },
  modalProductsPane: {
    flex: 1.05,
    minHeight: 0,
    padding: 18,
    borderRightWidth: 1,
    borderRightColor: POS_COLORS.line,
  },
  modalFormPane: {
    flex: 0.95,
    minHeight: 0,
    backgroundColor: POS_COLORS.surfaceStrong,
  },
  modalFormPaneContent: {
    padding: 20,
  },
  paneHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  paneHeading: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 14,
    fontWeight: '800',
  },
  paneCount: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 11,
    fontWeight: '700',
  },
  modalProductsList: {
    paddingBottom: 4,
  },
  pizzaModalContainer: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    width: '100%',
    maxWidth: 740,
    maxHeight: '90%',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.34,
    shadowRadius: 28,
    elevation: 20,
  },
  pizzaModalHeader: {
    flexShrink: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: POS_COLORS.line,
    backgroundColor: POS_COLORS.surfaceStrong,
  },
  pizzaModalTitle: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontWeight: '900',
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.4,
  },
  pizzaModalSubtitle: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  pizzaModalScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  pizzaOptionsBody: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 14,
    backgroundColor: POS_COLORS.canvas,
  },
  pizzaSectionBlock: {
    gap: 8,
  },
  pizzaSectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  pizzaSectionLabel: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  pizzaRuleHint: {
    color: POS_COLORS.primaryDark,
    fontFamily: FONT_BODY,
    fontSize: 11,
    fontWeight: '800',
  },
  clearSecondFlavorIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#EFC9CD',
  },
  secondFlavorCarousel: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 2,
    paddingRight: 6,
  },
  carouselFlavorCard: {
    width: 158,
    borderRadius: 14,
    backgroundColor: POS_COLORS.surfaceStrong,
    borderWidth: 1.5,
    borderColor: POS_COLORS.line,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  carouselFlavorCardActive: {
    backgroundColor: POS_COLORS.primarySoft,
    borderColor: POS_COLORS.primary,
    borderWidth: 2,
  },
  carouselFlavorImage: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: POS_COLORS.line,
    flexShrink: 0,
  },
  carouselFlavorInfo: {
    flex: 1,
    minWidth: 0,
  },
  carouselFlavorBadge: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 1,
  },
  carouselFlavorBadgeActive: {
    color: POS_COLORS.primary,
  },
  carouselFlavorTitle: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '800',
  },
  carouselFlavorTitleActive: {
    color: POS_COLORS.primaryDark,
    fontWeight: '900',
  },
  carouselFlavorPrice: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 3,
  },
  carouselFlavorPriceActive: {
    color: POS_COLORS.primaryDark,
  },
  pizzaCrustRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pizzaCrustRowMobile: {
    flexDirection: 'column',
  },
  pizzaOptionCardHorizontal: {
    flex: 1,
  },
  pizzaModalFooter: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: POS_COLORS.line,
    backgroundColor: POS_COLORS.surfaceStrong,
    gap: 10,
  },
  pizzaModalFooterWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  pizzaFooterSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pizzaFooterSummaryRowWide: {
    flex: 1,
  },
  pizzaFooterSummaryLabel: {
    color: POS_COLORS.primary,
    fontFamily: FONT_BODY,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  pizzaFooterSummaryName: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  pizzaFooterTotalValue: {
    color: POS_COLORS.primaryDark,
    fontFamily: FONT_BODY,
    fontSize: 20,
    fontWeight: '900',
  },
  pizzaConfirmButton: {
    height: 46,
    borderRadius: 12,
    backgroundColor: POS_COLORS.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  pizzaConfirmButtonWide: {
    minWidth: 250,
  },
  pizzaConfirmButtonText: {
    color: '#FFFFFF',
    fontFamily: FONT_BODY,
    fontSize: 14.5,
    fontWeight: '800',
  },
  cartBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 3,
    marginBottom: 2,
  },
  pizzaOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: POS_COLORS.line,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  pizzaOptionCardStuffed: {
    backgroundColor: POS_COLORS.primarySoft,
    borderColor: POS_COLORS.primary,
  },
  pizzaOptionCopy: {
    flex: 1,
    minWidth: 0,
  },
  pizzaOptionBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pizzaOptionTitle: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 15,
    fontWeight: '800',
  },
  pizzaOptionTitleStuffed: {
    color: POS_COLORS.primaryDark,
  },
  pizzaOptionDesc: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  pizzaOptionDescStuffed: {
    color: POS_COLORS.primaryDark,
    fontFamily: FONT_BODY,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  pizzaOptionPricePill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    flexShrink: 0,
  },
  pizzaOptionPricePillStuffed: {
    backgroundColor: POS_COLORS.primaryDark,
    borderColor: POS_COLORS.primaryDark,
  },
  pizzaOptionPriceText: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 13,
    fontWeight: '800',
  },
  pizzaOptionPriceTextStuffed: {
    color: '#FFFFFF',
  },
  cartCrustBadge: {
    alignSelf: 'flex-start',
    marginTop: 3,
    marginBottom: 2,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  cartCrustBadgeStuffed: {
    backgroundColor: POS_COLORS.primarySoft,
    borderColor: '#C7DDCE',
  },
  cartCrustBadgeText: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 10,
    fontWeight: '800',
  },
  cartCrustBadgeTextStuffed: {
    color: POS_COLORS.primaryDark,
  },
  cartItemCard: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderRadius: 14,
    padding: 12,
    marginBottom: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    shadowColor: '#17221B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.045,
    shadowRadius: 8,
    elevation: 1,
  },
  cartItemCardMobile: {
    alignItems: 'stretch',
    flexDirection: 'column',
    gap: 11,
  },
  cartItemInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  cartItemInfoMobile: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    width: '100%',
  },
  cartItemImage: {
    width: 54,
    height: 54,
    borderRadius: 12,
    marginRight: 11,
    backgroundColor: 'rgba(0, 0, 0, 0.06)',
  },
  cartItemNameContainer: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  cartItemName: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: POS_COLORS.ink,
    fontSize: 14,
    lineHeight: 18,
  },
  cartItemPrice: {
    ...TYPOGRAPHY.caption,
    color: POS_COLORS.primary,
    fontWeight: '700',
    marginTop: 2,
    fontSize: 13,
  },
  cartItemUnitPrice: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '600',
    marginTop: 1,
  },
  cartItemActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cartItemActionsMobile: {
    justifyContent: 'flex-end',
  },
  qtyButton: {
    backgroundColor: POS_COLORS.surfaceStrong,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyButtonText: {
    color: POS_COLORS.primaryDark,
    fontSize: 16,
    fontWeight: '800',
  },
  qtyButtonAdd: {
    backgroundColor: POS_COLORS.primaryDark,
    borderColor: POS_COLORS.primaryDark,
  },
  qtyButtonTextAdd: {
    color: '#FFFFFF',
  },
  qtyText: {
    color: POS_COLORS.ink,
    fontSize: 15,
    fontWeight: '800',
    marginHorizontal: SPACING.sm,
    minWidth: 16,
    textAlign: 'center',
  },
  removeCartItemButton: {
    marginLeft: 7,
    width: 30,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF1F2',
    borderRadius: 9,
  },
  removeCartItemButtonText: {
    color: COLORS.danger,
    fontSize: 14,
    fontWeight: '700',
  },
  modalFooter: {
    flexShrink: 0,
    minHeight: 86,
    paddingHorizontal: 26,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: POS_COLORS.line,
    backgroundColor: POS_COLORS.surfaceStrong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
  },
  modalFooterMobile: {
    minHeight: 0,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 12,
  },
  modalFooterCompact: {
    minHeight: 0,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 14,
  },
  modalTotalRow: {
    flex: 1,
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: 2,
    marginBottom: 0,
  },
  modalTotalRowMobile: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    width: '100%',
  },
  modalTotalLabel: {
    fontFamily: FONT_BODY,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1.1,
    color: POS_COLORS.muted,
  },
  modalTotalHelper: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 10,
    fontWeight: '600',
    marginTop: 3,
  },
  modalTotalValue: {
    ...TYPOGRAPHY.h2,
    color: POS_COLORS.primary,
    fontSize: 22,
    fontWeight: '900',
  },
  checkoutButton: {
    minWidth: 280,
    backgroundColor: POS_COLORS.primaryDark,
    borderRadius: 13,
    paddingVertical: SPACING.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    shadowColor: POS_COLORS.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  checkoutButtonMobile: {
    minWidth: 0,
    width: '100%',
  },
  checkoutButtonDisabled: {
    opacity: 0.6,
  },
  checkoutButtonText: {
    ...TYPOGRAPHY.button,
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  modalFormContainer: {
    width: '100%',
  },
  modalFormContainerMobile: {
    marginTop: 8,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: POS_COLORS.line,
  },
  formSectionHeading: {
    marginBottom: 17,
  },
  formSectionEyebrow: {
    color: POS_COLORS.primary,
    fontFamily: FONT_BODY,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.25,
    marginBottom: 3,
  },
  formSectionTitle: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontWeight: '900',
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.35,
  },
  formRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  formRowMobile: {
    flexDirection: 'column',
    gap: 12,
  },
  formHalfInputWrapper: {
    flex: 1,
    minWidth: 0,
  },
  formInputFull: {
    width: '100%',
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
  },
  formInputLabel: {
    ...TYPOGRAPHY.caption,
    color: POS_COLORS.muted,
    fontWeight: '800',
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 0.45,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  formInput: {
    ...TYPOGRAPHY.body,
    height: 44,
    backgroundColor: POS_COLORS.surface,
    borderColor: POS_COLORS.line,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    color: POS_COLORS.ink,
    fontSize: 14,
  },
  deliveryModeSection: {
    marginBottom: 14,
  },
  deliveryModeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  deliveryModeOption: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    backgroundColor: POS_COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deliveryModeOptionActive: {
    backgroundColor: POS_COLORS.primaryDark,
    borderColor: POS_COLORS.primaryDark,
  },
  deliveryModeOptionText: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 12,
    fontWeight: '800',
  },
  deliveryModeOptionTextActive: {
    color: '#FFFFFF',
  },
  deliveryDetailsBox: {
    marginBottom: 14,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C7DDCE',
    backgroundColor: POS_COLORS.primarySoft,
    gap: 4,
  },
  deliveryDetailsHeader: {
    marginBottom: 8,
  },
  deliveryDetailsTitle: {
    color: POS_COLORS.primaryDark,
    fontFamily: FONT_BODY,
    fontSize: 13,
    fontWeight: '900',
  },
  deliveryDetailsSubtitle: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  deliveryFieldBlock: {
    marginBottom: 10,
  },
  deliveryUrlHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  deliveryUrlHelpers: {
    flexDirection: 'row',
    gap: 6,
  },
  miniActionPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  miniActionPillActive: {
    backgroundColor: POS_COLORS.primaryDark,
    borderColor: POS_COLORS.primaryDark,
  },
  miniActionPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
  miniActionPillTextActive: {
    color: '#FFFFFF',
  },
  miniMapaCard: {
    marginTop: 8,
    padding: 10,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    gap: 6,
  },
  miniMapaTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: POS_COLORS.ink,
  },
  miniMapaSubtitle: {
    fontSize: 10,
    color: POS_COLORS.muted,
  },
  quickZonesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  quickZoneChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  quickZoneChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: POS_COLORS.ink,
  },
  generateFromAddressBtn: {
    marginTop: 4,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: POS_COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#C7DDCE',
    alignItems: 'center',
  },
  generateFromAddressBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: POS_COLORS.primaryDark,
  },
  rucLookupSection: {
    marginBottom: 14,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    backgroundColor: '#FBFCFB',
  },
  rucInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  rucInputShell: {
    flex: 1,
    minWidth: 0,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: POS_COLORS.line,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  rucInputShellSuccess: {
    borderColor: '#8DB79B',
  },
  rucInputShellError: {
    borderColor: '#D99BA1',
  },
  rucInput: {
    flex: 1,
    minWidth: 0,
    height: 44,
    paddingHorizontal: 12,
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.25,
  },
  rucInlineClear: {
    width: 34,
    height: 34,
    marginRight: 5,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: POS_COLORS.surface,
  },
  rucInlineClearText: {
    color: POS_COLORS.muted,
    fontSize: 12,
    fontWeight: '800',
  },
  rucSearchButton: {
    height: 46,
    minWidth: 88,
    paddingHorizontal: 14,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: POS_COLORS.primaryDark,
  },
  rucSearchButtonDisabled: {
    opacity: 0.72,
  },
  rucSearchButtonText: {
    color: '#FFFFFF',
    fontFamily: FONT_BODY,
    fontSize: 11,
    fontWeight: '800',
  },
  rucHelperText: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 9,
    lineHeight: 13,
    fontWeight: '600',
    marginTop: 7,
  },
  rucErrorText: {
    flex: 1,
    color: '#A52B35',
    fontFamily: FONT_BODY,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
  },
  rucErrorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F2C4C8',
    backgroundColor: '#FFF1F2',
  },
  rucErrorAction: {
    color: '#A52B35',
    fontFamily: FONT_BODY,
    fontSize: 10,
    fontWeight: '900',
    textDecorationLine: 'underline',
  },
  rucResultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 9,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#C7DDCE',
    backgroundColor: '#F0F7F2',
  },
  rucResultCardWarning: {
    borderColor: '#E7CE92',
    backgroundColor: '#FFF8E8',
  },
  rucResultStatusIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: POS_COLORS.primary,
  },
  rucResultStatusIconWarning: {
    backgroundColor: '#A66A16',
  },
  rucResultStatusIconText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  rucResultCopy: {
    flex: 1,
  },
  rucResultEyebrow: {
    color: POS_COLORS.primary,
    fontFamily: FONT_BODY,
    fontSize: 8,
    lineHeight: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  rucResultName: {
    color: POS_COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '800',
  },
  rucResultMeta: {
    color: POS_COLORS.muted,
    fontFamily: FONT_BODY,
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  rucChangeButton: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#C7DDCE',
    backgroundColor: '#FFFFFF',
  },
  rucChangeButtonText: {
    color: POS_COLORS.primaryDark,
    fontFamily: FONT_BODY,
    fontSize: 9,
    fontWeight: '900',
  },
  conditionSection: {
    marginBottom: 13,
  },
  notesInput: {
    height: 74,
    paddingTop: 11,
    textAlignVertical: 'top',
  },
  paymentSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 13,
    gap: 5,
  },
  paymentOption: {
    flex: 1,
    height: 40,
    backgroundColor: POS_COLORS.surface,
    borderColor: POS_COLORS.line,
    borderWidth: 1,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paymentOptionSelected: {
    backgroundColor: POS_COLORS.primaryDark,
    borderColor: POS_COLORS.primaryDark,
  },
  paymentOptionText: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    fontWeight: '600',
    color: POS_COLORS.muted,
  },
  paymentOptionTextSelected: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  condicionBadge: {
    flex: 1,
    height: 38,
    backgroundColor: POS_COLORS.surface,
    borderColor: POS_COLORS.line,
    borderWidth: 1,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  condicionBadgeActive: {
    backgroundColor: POS_COLORS.primaryDark,
    borderColor: POS_COLORS.primaryDark,
  },
  condicionBadgeText: {
    ...TYPOGRAPHY.caption,
    fontSize: 12,
    fontWeight: '600',
    color: POS_COLORS.muted,
  },
  condicionBadgeTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  segmentedControl: {
    flexDirection: 'row',
    gap: 6,
  },
  // ─── Dual-Column Lateral Drawer (Anclado a la derecha, estilo de la imagen) ──
  drawerOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'stretch',
  },
  dualDrawerContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    width: 380,
    maxWidth: '92%',
    height: '100%',
    flexShrink: 0,
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
    overflow: 'hidden',
    borderLeftWidth: 1,
    borderLeftColor: POS_COLORS.line,
    // Sombra hacia la izquierda
    shadowColor: '#000',
    shadowOffset: { width: -4, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 20,
  },
  dualDrawerContainerMobile: {
    width: '90%',
    maxWidth: 340,
    borderTopLeftRadius: 20,
    borderBottomLeftRadius: 20,
  },
  dualDrawerInner: {
    flex: 1,
    flexDirection: 'row',
    height: '100%',
  },
  // Columna 1: Rail Izquierdo
  railColumn: {
    width: 96,
    flexShrink: 0,
    height: '100%',
    backgroundColor: POS_COLORS.canvas,
    borderRightWidth: 1,
    borderRightColor: POS_COLORS.line,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  railColumnMobile: {
    width: 82,
    paddingTop: Platform.OS === 'ios' ? 44 : 16,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
  },
  railScroll: {
    flex: 1,
    width: '100%',
  },
  railScrollContent: {
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    gap: 10,
  },
  railScrollContentMobile: {
    paddingVertical: SPACING.xs,
    gap: 8,
  },
  railTabItem: {
    width: 80,
    minHeight: 68,
    flexShrink: 0,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    marginVertical: 2,
    gap: 6,
    backgroundColor: 'transparent',
  },
  railTabItemMobile: {
    width: 70,
    minHeight: 62,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 5,
  },
  railTabItemSelected: {
    backgroundColor: POS_COLORS.primarySoft,
    borderWidth: 1.5,
    borderColor: POS_COLORS.primary,
  },
  railTabIcon: {
    width: 24,
    height: 24,
    flexShrink: 0,
  },
  railTabIconMobile: {
    width: 22,
    height: 22,
  },
  railTabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: POS_COLORS.muted,
    textAlign: 'center',
  },
  railTabLabelMobile: {
    fontSize: 10.5,
  },
  railTabLabelSelected: {
    color: POS_COLORS.primaryDark,
    fontWeight: '800',
  },
  // Columna 2: Submenú Derecho
  submenuColumn: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    backgroundColor: POS_COLORS.surfaceStrong,
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'ios' ? 46 : 16,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  submenuColumnMobile: {
    paddingHorizontal: 14,
    paddingTop: Platform.OS === 'ios' ? 42 : 14,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
  },
  submenuHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginBottom: 10,
  },
  submenuCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: POS_COLORS.canvas,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  submenuCloseText: {
    color: POS_COLORS.muted,
    fontSize: 14,
    fontWeight: '700',
  },
  submenuScroll: {
    flex: 1,
  },
  submenuScrollContent: {
    paddingTop: 2,
    paddingBottom: 16,
  },
  submenuMainPill: {
    backgroundColor: POS_COLORS.primary,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 16,
    shadowColor: POS_COLORS.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  submenuMainPillMobile: {
    paddingVertical: 12,
    paddingHorizontal: 13,
    marginBottom: 12,
    borderRadius: 12,
  },
  submenuMainPillText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  submenuMainPillTextMobile: {
    fontSize: 13.5,
  },
  submenuMainPillSub: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    letterSpacing: 0.5,
  },
  submenuLinksList: {
    gap: 8,
  },
  submenuInfoCard: {
    backgroundColor: 'transparent',
    paddingVertical: 4,
    paddingHorizontal: 2,
    marginBottom: 14,
  },
  submenuInfoRow: {
    paddingVertical: 8,
  },
  submenuInfoRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: POS_COLORS.line,
  },
  submenuInfoLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: POS_COLORS.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  submenuInfoValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: POS_COLORS.ink,
  },
  submenuFooter: {
    paddingTop: 12,
  },
  submenuFooterBtn: {
    alignItems: 'center',
  },
  submenuLinkItem: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: BORDER_RADIUS.md,
    backgroundColor: POS_COLORS.surface,
    borderWidth: 1,
    borderColor: POS_COLORS.line,
  },
  submenuLinkItemMobile: {
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  submenuLinkItemDanger: {
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
  submenuLinkText: {
    color: POS_COLORS.ink,
    fontSize: 13.5,
    fontWeight: '600',
  },
  submenuLinkTextMobile: {
    fontSize: 12.5,
  },
  submenuLinkDanger: {
    color: COLORS.danger,
    fontWeight: '700',
  },
  // Stats Modal
  statsScreenContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  statsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(92, 139, 248, 0.15)',
    backgroundColor: '#FFFFFF',
  },
  statsHeaderTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.primary,
  },
  statsCloseButton: {
    paddingVertical: SPACING.xs + 2,
    paddingHorizontal: SPACING.md,
    backgroundColor: '#F1F5F9',
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(92, 139, 248, 0.15)',
  },
  statsCloseButtonText: {
    color: '#475569',
    fontWeight: '700',
  },
  statsLoader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statsLoaderText: {
    ...TYPOGRAPHY.bodyMuted,
    marginTop: SPACING.md,
    color: '#64748B',
  },
  statsContentContainer: {
    flex: 1,
    padding: SPACING.md,
  },
  statsDateRangeCard: {
    backgroundColor: 'rgba(92, 139, 248, 0.12)',
    borderColor: COLORS.primary,
    borderWidth: 1,
    borderRadius: BORDER_RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statsDateRangeLabel: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: '#64748B',
  },
  statsDateRangeValue: {
    ...TYPOGRAPHY.body,
    fontWeight: '800',
    color: COLORS.primary,
  },
  kpiCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: 'rgba(92, 139, 248, 0.15)',
    alignItems: 'center',
  },
  kpiLabel: {
    ...TYPOGRAPHY.caption,
    color: '#64748B',
    letterSpacing: 1.5,
    fontWeight: '800',
  },
  kpiValue: {
    fontSize: 32,
    fontWeight: '900',
    color: '#0F172A',
    marginVertical: SPACING.xs,
  },
  kpiSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '600',
  },
  statsSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: 'rgba(92, 139, 248, 0.15)',
  },
  statsSectionTitle: {
    ...TYPOGRAPHY.h3,
    marginBottom: SPACING.sm,
    color: '#0F172A',
  },
  statsSectionSubTitle: {
    ...TYPOGRAPHY.caption,
    marginBottom: SPACING.md,
    color: '#64748B',
  },
  noDataText: {
    ...TYPOGRAPHY.bodyMuted,
    textAlign: 'center',
    paddingVertical: SPACING.md,
    color: '#64748B',
  },
  paymentProgressContainer: {
    marginTop: SPACING.xs,
  },
  paymentProgressItem: {
    marginBottom: SPACING.md,
  },
  paymentProgressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  paymentProgressLabel: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: '#0F172A',
  },
  paymentProgressValue: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: COLORS.primary,
  },
  progressBarBg: {
    height: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: BORDER_RADIUS.round,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.success,
  },
  topProductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(92, 139, 248, 0.08)',
  },
  topProductIndex: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primary,
    marginRight: SPACING.md,
    width: 24,
  },
  topProductName: {
    flex: 1,
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: '#0F172A',
  },
  topProductQty: {
    ...TYPOGRAPHY.body,
    fontWeight: '800',
    color: '#64748B',
  },
  transactionCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: BORDER_RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: 'rgba(92, 139, 248, 0.15)',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  transactionMainInfo: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  transactionId: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: '#0F172A',
  },
  transactionDate: {
    ...TYPOGRAPHY.caption,
    color: '#64748B',
    marginVertical: 2,
  },
  transactionDetails: {
    ...TYPOGRAPHY.caption,
    color: '#475569',
  },
  transactionPayType: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondary,
    fontWeight: '700',
    marginTop: 2,
  },
  transactionRightInfo: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  transactionTotal: {
    ...TYPOGRAPHY.body,
    fontWeight: '800',
    color: COLORS.secondary,
    fontSize: 16,
    marginBottom: SPACING.xs,
  },
  deleteTransactionButton: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: COLORS.danger,
    borderWidth: 1,
    borderRadius: BORDER_RADIUS.sm,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  deleteTransactionText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: '700',
  },
  // Confirm Delete Dialog
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  confirmBox: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(92, 139, 248, 0.2)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  confirmEmoji: {
    fontSize: 48,
    marginBottom: SPACING.sm,
  },
  confirmTitle: {
    ...TYPOGRAPHY.h2,
    textAlign: 'center',
    marginBottom: SPACING.sm,
    color: '#0F172A',
  },
  confirmText: {
    ...TYPOGRAPHY.bodyMuted,
    textAlign: 'center',
    marginBottom: SPACING.lg,
    lineHeight: 20,
    color: '#64748B',
  },
  confirmButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  confirmBtn: {
    flex: 1,
    height: 46,
    borderRadius: BORDER_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
  },
  confirmBtnCancel: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  confirmBtnCancelText: {
    color: '#475569',
    fontWeight: '700',
  },
  confirmBtnDelete: {
    backgroundColor: COLORS.danger,
  },
  confirmBtnDeleteText: {
    color: COLORS.textLight,
    fontWeight: '700',
  },
  sucursalFilterCard: {
    backgroundColor: COLORS.card,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sucursalFilterLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    fontWeight: '800',
    marginBottom: SPACING.xs,
    letterSpacing: 1,
  },
  sucursalFilterList: {
    paddingVertical: 4,
    gap: 8,
  },
  sucursalFilterButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: BORDER_RADIUS.md,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sucursalFilterButtonSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  sucursalFilterButtonText: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  sucursalFilterButtonTextSelected: {
    color: COLORS.textLight,
    fontWeight: '800',
  },
  cocinaButton: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
    paddingHorizontal: SPACING.md,
  },
  cocinaButtonText: {
    color: COLORS.textLight,
    fontWeight: '700',
    fontSize: 14,
  },
  reloadButton: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: COLORS.success,
  },
  reloadButtonText: {
    fontSize: 18,
  },
});
