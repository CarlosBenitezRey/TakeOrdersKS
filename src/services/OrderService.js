import pedidoRepository from '../repositories/PedidoRepository';
import usuarioRepository from '../repositories/UsuarioRepository';

// Transiciones válidas del ciclo de vida de un pedido (State Machine)
const TRANSICIONES_VALIDAS = {
  pendiente: ['listo'],
  listo: ['entregado'],
  entregado: [],
};

/**
 * OrderService
 * Contiene toda la lógica de negocio relacionada con pedidos:
 * construcción, validación, persistencia y gestión de estados.
 */
class OrderService {
  /**
   * Crea un nuevo pedido a partir del carrito y los datos del formulario.
   * Valida el carrito, verifica la FK del usuario y persiste en la BD.
   *
   * @param {Array}  carrito            - Array de { producto, cantidad }.
   * @param {object} opciones
   * @param {string} opciones.mesa
   * @param {string} opciones.cliente
   * @param {string} opciones.notas
   * @param {string} opciones.metodoPago - 'efectivo'|'tarjeta'|'transferencia'|'qr'
   * @param {string} opciones.sucursalId
   * @param {string} opciones.usuarioId
   * @returns {object} El pedido creado.
   * @throws {Error} Si el carrito está vacío.
   */
  async crearPedido(
    carrito,
    {
      tipoPedido = 'local',
      mesa,
      cliente,
      telefono,
      direccion,
      ubicacionUrl,
      notas,
      metodoPago,
      sucursalId,
      usuarioId,
    }
  ) {
    if (!carrito || carrito.length === 0) {
      throw new Error('El carrito no puede estar vacío');
    }

    const modalidad = ['local', 'retiro', 'delivery'].includes(tipoPedido)
      ? tipoPedido
      : 'local';

    // Calcular total
    const total = carrito.reduce(
      (sum, item) => sum + item.producto.precio * item.cantidad,
      0
    );

    // Verificar si el usuario existe en la tabla 'usuarios' para no violar la FK
    let usuarioIdValido = null;
    if (usuarioId) {
      const existe = await usuarioRepository.existeEnTabla(usuarioId);
      usuarioIdValido = existe ? usuarioId : null;
    }

    const mesaFinal =
      modalidad === 'local'
        ? mesa?.trim() || null
        : modalidad === 'retiro'
        ? 'Para retirar'
        : 'Delivery';

    const entregaNormalizada = this._normalizarDatosEntrega(
      direccion,
      ubicacionUrl
    );

    const metadataEntrega = {
      tipoPedido: modalidad,
      telefono: telefono?.trim() || null,
      direccion: entregaNormalizada.direccion || null,
      ubicacionUrl: entregaNormalizada.ubicacionUrl || null,
      detallesItems: carrito.map((item) => ({
        producto_id: item.producto.id,
        cantidad: item.cantidad,
        precio: item.producto.precio,
        esMitadYMitad: Boolean(item.producto.esMitadYMitad),
        saboresLabel: item.producto.saboresLabel || null,
        segundaMitadNombre: item.producto.segundaMitadNombre || null,
        conBordeRelleno: Boolean(item.producto.conBordeRelleno),
        precioBorde: Number(item.producto.precioBorde || 0),
        nombreBase: item.producto.nombreOriginal || item.producto.nombre,
        nombreMostrar: item.producto.nombre,
      })),
    };

    const pedidoData = {
      estado: 'pendiente',
      tipo: modalidad,
      mesa: mesaFinal,
      cliente: cliente?.trim() || null,
      notas: notas?.trim() || null,
      observacion: JSON.stringify(metadataEntrega),
      total,
      metodo_pago: metodoPago || 'efectivo',
      usuario_id: usuarioIdValido,
      sucursal_id: sucursalId || null,
    };

    const detalles = carrito.map((item) => ({
      producto_id: item.producto.id,
      cantidad: item.cantidad,
      precio: item.producto.precio,
    }));

    return await pedidoRepository.crear(pedidoData, detalles);
  }

  /**
   * Registra una operación/venta de una fecha anterior directamente como `entregado`,
   * sin disparar comandas en Cocina ni en Delivery, para reflejarla en el Balance.
   *
   * @param {Array}  carrito - Array de { producto, cantidad }.
   * @param {object} opciones
   * @param {string} opciones.fechaIso - Fecha/hora ISO de la operación.
   * @param {string} opciones.tipoPedido - 'local'|'retiro'|'delivery'
   * @param {string} opciones.metodoPago - 'efectivo'|'tarjeta'|'transferencia'|'qr'
   * @param {string|null} opciones.sucursalId - UUID real de la sucursal.
   * @param {string|null} opciones.usuarioId
   * @param {string} opciones.cliente
   * @param {string} opciones.notas
   */
  async crearPedidoRetroactivo(
    carrito,
    {
      fechaIso,
      tipoPedido = 'local',
      metodoPago = 'efectivo',
      sucursalId = null,
      usuarioId = null,
      cliente = '',
      notas = '',
    }
  ) {
    if (!carrito || carrito.length === 0) {
      throw new Error('Seleccioná al menos un producto para registrar la operación');
    }

    const fechaDate = fechaIso ? new Date(fechaIso) : null;
    if (!fechaDate || Number.isNaN(fechaDate.getTime())) {
      throw new Error('Ingresá una fecha y hora válida');
    }
    if (fechaDate.getTime() > Date.now() + 60 * 1000) {
      throw new Error('La fecha de la operación anterior no puede ser futura');
    }

    const modalidad = ['local', 'retiro', 'delivery'].includes(tipoPedido)
      ? tipoPedido
      : 'local';

    const total = carrito.reduce(
      (sum, item) => sum + Number(item.producto.precio || 0) * Number(item.cantidad || 0),
      0
    );

    let usuarioIdValido = null;
    if (usuarioId) {
      const existe = await usuarioRepository.existeEnTabla(usuarioId);
      usuarioIdValido = existe ? usuarioId : null;
    }

    const mesaFinal =
      modalidad === 'retiro'
        ? 'Para retirar'
        : modalidad === 'delivery'
          ? 'Delivery'
          : 'Carga anterior';

    const metadataEntrega = {
      tipoPedido: modalidad,
      esRetroactivo: true,
      cargadoEn: new Date().toISOString(),
      detallesItems: carrito.map((item) => ({
        producto_id: item.producto.id,
        cantidad: item.cantidad,
        precio: item.producto.precio,
        nombreBase: item.producto.nombreOriginal || item.producto.nombre,
        nombreMostrar: item.producto.nombre,
      })),
    };

    const pedidoData = {
      estado: 'entregado',
      tipo: modalidad,
      mesa: mesaFinal,
      cliente: cliente?.trim() || null,
      notas: notas?.trim() || null,
      observacion: JSON.stringify(metadataEntrega),
      total,
      metodo_pago: metodoPago || 'efectivo',
      usuario_id: usuarioIdValido,
      sucursal_id: sucursalId || null,
      created_at: fechaDate.toISOString(),
    };

    const detalles = carrito.map((item) => ({
      producto_id: item.producto.id,
      cantidad: item.cantidad,
      precio: item.producto.precio,
    }));

    return await pedidoRepository.crear(pedidoData, detalles);
  }

  /**
   * Separa limpiamente una URL de ubicación (Google Maps / Waze / https)
   * de cualquier texto de referencia o dirección escrita, evitando que se
   * mezclen al abrir el mapa.
   */
  _normalizarDatosEntrega(rawDireccion = '', rawUbicacionUrl = '') {
    const dirTexto = String(rawDireccion || '').trim();
    const urlTexto = String(rawUbicacionUrl || '').trim();

    const urlRegex =
      /(https?:\/\/[^\s]+|(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.com(?:\.[a-z]{2})?\/maps|maps\.google\.com|waze\.com|ul\.waze\.com)[^\s]*)/i;

    const limpiarUrl = (match) => {
      if (!match) return '';
      let cleaned = match.replace(/[),.;]+$/, '').trim();
      if (!/^https?:\/\//i.test(cleaned)) {
        cleaned = `https://${cleaned}`;
      }
      return cleaned;
    };

    const matchEnUrl = urlTexto.match(urlRegex);
    const matchEnDir = dirTexto.match(urlRegex);

    const ubicacionUrlLimpia = matchEnUrl
      ? limpiarUrl(matchEnUrl[0])
      : matchEnDir
        ? limpiarUrl(matchEnDir[0])
        : '';

    const quitarUrl = (texto, match) => {
      if (!texto) return '';
      if (!match) return texto.trim();
      return texto.replace(match[0], '').replace(/\s{2,}/g, ' ').trim();
    };

    const dirSinUrl = quitarUrl(dirTexto, matchEnDir);
    const restoUrlSinLink = matchEnUrl
      ? quitarUrl(urlTexto, matchEnUrl)
      : urlTexto && !ubicacionUrlLimpia
        ? urlTexto
        : '';

    let direccionLimpia = dirSinUrl;
    if (restoUrlSinLink) {
      if (!direccionLimpia) {
        direccionLimpia = restoUrlSinLink;
      } else if (
        !direccionLimpia.toLowerCase().includes(restoUrlSinLink.toLowerCase())
      ) {
        direccionLimpia = `${direccionLimpia} · ${restoUrlSinLink}`;
      }
    }

    let mapsUrl = '';
    if (ubicacionUrlLimpia) {
      mapsUrl = ubicacionUrlLimpia;
    } else if (direccionLimpia) {
      mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        direccionLimpia
      )}`;
    }

    return {
      direccion: direccionLimpia,
      ubicacionUrl: ubicacionUrlLimpia,
      mapsUrl,
    };
  }

  /**
   * Extrae y normaliza los datos de modalidad y entrega (Local, Retiro o Delivery)
   * desde los campos `tipo`, `observacion` y `mesa` de un pedido.
   *
   * @param {object} pedido - Registro de la tabla `pedidos`.
   * @returns {object} { tipoPedido, esDelivery, esRetiro, esLocal, telefono, direccion, ubicacionUrl, mapsUrl }
   */
  extraerDatosEntrega(pedido) {
    let parsed = {};
    if (pedido?.observacion && typeof pedido.observacion === 'string') {
      try {
        if (pedido.observacion.trim().startsWith('{')) {
          parsed = JSON.parse(pedido.observacion);
        }
      } catch (_err) {
        parsed = {};
      }
    }

    let tipoPedido = parsed.tipoPedido || pedido?.tipo || 'local';
    if (pedido?.mesa === 'Delivery') tipoPedido = 'delivery';
    if (pedido?.mesa === 'Para retirar') tipoPedido = 'retiro';

    const telefono = parsed.telefono || '';
    const { direccion, ubicacionUrl, mapsUrl } = this._normalizarDatosEntrega(
      parsed.direccion || '',
      parsed.ubicacionUrl || ''
    );

    return {
      tipoPedido,
      esDelivery: tipoPedido === 'delivery',
      esRetiro: tipoPedido === 'retiro',
      esLocal: tipoPedido === 'local',
      telefono,
      direccion,
      ubicacionUrl,
      mapsUrl,
      detallesItems: Array.isArray(parsed.detallesItems) ? parsed.detallesItems : [],
    };
  }

  /**
   * Obtiene el nombre y metadatos de variante (ej. Mitad y Mitad + Borde Catupiry) de una línea de detalle_pedido.
   */
  obtenerInfoDetalle(pedido, detalle, index = 0) {
    const nombreProdTabla = detalle?.productos?.nombre || 'Producto';
    const info = this.extraerDatosEntrega(pedido);
    const itemsMeta = info.detallesItems || [];

    const porIndice = itemsMeta[index];
    if (
      porIndice &&
      Number(porIndice.precio) === Number(detalle?.precio) &&
      Number(porIndice.cantidad) === Number(detalle?.cantidad)
    ) {
      return {
        nombreBase: porIndice.nombreBase || nombreProdTabla,
        esMitadYMitad: Boolean(porIndice.esMitadYMitad),
        saboresLabel: porIndice.saboresLabel || null,
        conBordeRelleno: Boolean(porIndice.conBordeRelleno),
        etiquetaBorde: porIndice.conBordeRelleno ? 'Borde Catupiry' : null,
      };
    }

    const coincidencia = itemsMeta.find(
      (m) =>
        (m.conBordeRelleno || m.esMitadYMitad) &&
        Number(m.precio) === Number(detalle?.precio) &&
        Number(m.cantidad) === Number(detalle?.cantidad)
    );

    if (coincidencia) {
      return {
        nombreBase: coincidencia.nombreBase || nombreProdTabla,
        esMitadYMitad: Boolean(coincidencia.esMitadYMitad),
        saboresLabel: coincidencia.saboresLabel || null,
        conBordeRelleno: Boolean(coincidencia.conBordeRelleno),
        etiquetaBorde: coincidencia.conBordeRelleno ? 'Borde Catupiry' : null,
      };
    }

    return {
      nombreBase: nombreProdTabla,
      esMitadYMitad: false,
      saboresLabel: null,
      conBordeRelleno: false,
      etiquetaBorde: null,
    };
  }

  /**
   * Cambia el estado de un pedido validando que la transición sea válida.
   * Implementa una State Machine para el ciclo de vida del pedido.
   *
   * @param {string|number} pedidoId     - ID del pedido.
   * @param {string}        estadoActual - Estado actual del pedido.
   * @param {string}        nuevoEstado  - Estado destino.
   * @throws {Error} Si la transición no es válida.
   */
  async cambiarEstado(pedidoId, estadoActual, nuevoEstado) {
    const transicionesPermitidas = TRANSICIONES_VALIDAS[estadoActual] || [];

    if (!transicionesPermitidas.includes(nuevoEstado)) {
      throw new Error(
        `Transición inválida: no se puede pasar de "${estadoActual}" a "${nuevoEstado}"`
      );
    }

    await pedidoRepository.actualizarEstado(pedidoId, nuevoEstado);
  }

  /**
   * Elimina un pedido y su detalle permanentemente.
   * @param {string|number} pedidoId - ID del pedido a eliminar.
   */
  async eliminarPedido(pedidoId) {
    await pedidoRepository.eliminar(pedidoId);
  }

  /**
   * Obtiene los pedidos activos (pendiente/listo) de una sucursal.
   * @param {string|null} sucursalId     - ID de la sucursal o 'all'.
   * @param {string|null} userSucursalId - Sucursal fija del usuario (desde su perfil).
   * @returns {Array} Lista de pedidos activos.
   */
  async getPedidosActivos(sucursalId, userSucursalId = null) {
    return await pedidoRepository.getPedidosActivos(sucursalId, userSucursalId);
  }

  /**
   * Suscribe a cambios en tiempo real de la tabla pedidos.
   * @param {function} callback - Función llamada con cada evento de cambio.
   * @returns {object} Canal de suscripción (guardar para cancelarlo en cleanup).
   */
  suscribirCambiosPedidos(callback) {
    return pedidoRepository.suscribirCambios(callback);
  }

  /**
   * Cancela una suscripción de tiempo real.
   * @param {object} channel - Canal devuelto por suscribirCambiosPedidos().
   */
  cancelarSuscripcion(channel) {
    pedidoRepository.cancelarSuscripcion(channel);
  }
}

// Exportar como Singleton
export default new OrderService();
