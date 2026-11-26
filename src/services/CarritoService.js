/**
 * CarritoService
 *
 * Encapsula toda la lógica de manipulación del carrito de compras.
 * Cada método es una función pura: recibe el estado actual del carrito
 * y devuelve el nuevo estado, sin efectos secundarios.
 * Esto facilita el testeo unitario y desacopla la lógica de la UI.
 */
class CarritoService {
  /**
   * Devuelve la clave única de una línea del carrito (permite separar una pizza
   * con borde normal de la misma pizza con borde relleno de Catupiry).
   */
  getItemKey(producto) {
    if (!producto) return '';
    if (typeof producto === 'string' || typeof producto === 'number') {
      return String(producto);
    }
    if (producto.cartKey) return String(producto.cartKey);
    return producto.conBordeRelleno
      ? `${producto.id}__borde_catupiry`
      : String(producto.id);
  }

  /**
   * Limpia el prefijo "Pizza " o "Pizza de " de un nombre para armar etiquetas "1/2 X + 1/2 Y".
   */
  limpiarNombreSabor(nombre = '') {
    return String(nombre)
      .replace(/^pizza\s+(de\s+)?/i, '')
      .trim() || String(nombre).trim();
  }

  /**
   * Construye la variante de producto para pizzas:
   * - Entera o Mitad y Mitad (2 sabores, tomando como base el de mayor precio).
   * - Borde normal o Borde relleno de Catupiry (+Gs. adicional sobre el mayor precio).
   *
   * @param {object} producto - Pizza principal seleccionada.
   * @param {boolean|object} opciones - Boolean (conBordeRelleno) u objeto { conBordeRelleno, segundaMitad }.
   */
  crearVariantePizza(producto, opciones = false) {
    if (!producto) return producto;

    const config =
      typeof opciones === 'boolean'
        ? { conBordeRelleno: opciones, segundaMitad: null }
        : opciones || {};

    const conBordeRelleno = Boolean(config.conBordeRelleno);
    const segundaMitad =
      config.segundaMitad && config.segundaMitad.id !== producto.id
        ? config.segundaMitad
        : null;

    const precio1 = Number(producto.precioBase ?? producto.precio ?? 0);
    const precio2 = segundaMitad
      ? Number(segundaMitad.precioBase ?? segundaMitad.precio ?? 0)
      : 0;

    // El precio base se toma de la pizza con mayor precio entre las seleccionadas
    const precioBase = Math.max(precio1, precio2);

    const borde1 = Number(producto.precio_borde_relleno ?? 10000);
    const borde2 = segundaMitad
      ? Number(segundaMitad.precio_borde_relleno ?? 10000)
      : 0;
    const precioBordeUnitario = Math.max(borde1, borde2);
    const precioBorde = conBordeRelleno ? precioBordeUnitario : 0;

    const nombre1Original = producto.nombreOriginal || producto.nombre;
    const sabor1 = this.limpiarNombreSabor(nombre1Original);
    const sabor2 = segundaMitad
      ? this.limpiarNombreSabor(segundaMitad.nombreOriginal || segundaMitad.nombre)
      : null;

    const esMitadYMitad = Boolean(segundaMitad);
    const saboresLabel = esMitadYMitad ? `Mitad ${sabor1} + Mitad ${sabor2}` : null;
    const nombreBase = esMitadYMitad
      ? `Pizza Mitad ${sabor1} + Mitad ${sabor2}`
      : nombre1Original;

    const mitadKey = esMitadYMitad ? `__mitad_${segundaMitad.id}` : '';
    const bordeKey = conBordeRelleno ? '__borde_catupiry' : '__normal';
    const cartKey = `${producto.id}${mitadKey}${bordeKey}`;

    return {
      ...producto,
      id: producto.id,
      cartKey,
      imagenNombreRef: nombre1Original,
      nombreOriginal: nombreBase,
      nombre: conBordeRelleno ? `${nombreBase} (Borde Relleno)` : nombreBase,
      precioBase,
      precio: precioBase + precioBorde,
      esMitadYMitad,
      segundaMitadId: segundaMitad?.id || null,
      segundaMitadNombre: segundaMitad?.nombre || null,
      saboresLabel,
      conBordeRelleno,
      precioBorde,
      bordeLabel: conBordeRelleno
        ? 'Con borde relleno de Catupiry'
        : 'Borde normal',
    };
  }

  /**
   * Agrega un producto al carrito.
   * Si la misma variante ya existe, incrementa su cantidad en 1.
   * Si es nueva, la agrega con cantidad = 1.
   *
   * @param {Array}  carrito  - Estado actual del carrito [{ producto, cantidad }].
   * @param {object} producto - Producto a agregar.
   * @returns {Array} Nuevo estado del carrito.
   */
  agregar(carrito, producto) {
    const targetKey = this.getItemKey(producto);
    const existente = carrito.find(
      (item) => this.getItemKey(item.producto) === targetKey
    );
    if (existente) {
      return carrito.map((item) =>
        this.getItemKey(item.producto) === targetKey
          ? { ...item, cantidad: item.cantidad + 1 }
          : item
      );
    }
    return [...carrito, { producto, cantidad: 1 }];
  }

  /**
   * Disminuye en 1 la cantidad de un producto en el carrito.
   * Si la cantidad llega a 0, elimina el ítem del carrito.
   *
   * @param {Array}  carrito  - Estado actual del carrito.
   * @param {object} producto - Producto a disminuir.
   * @returns {Array} Nuevo estado del carrito.
   */
  disminuir(carrito, producto) {
    const targetKey = this.getItemKey(producto);
    const existente = carrito.find(
      (item) => this.getItemKey(item.producto) === targetKey
    );
    if (!existente) return carrito;
    if (existente.cantidad > 1) {
      return carrito.map((item) =>
        this.getItemKey(item.producto) === targetKey
          ? { ...item, cantidad: item.cantidad - 1 }
          : item
      );
    }
    return carrito.filter(
      (item) => this.getItemKey(item.producto) !== targetKey
    );
  }

  /**
   * Elimina completamente un producto o variante del carrito, sin importar su cantidad.
   *
   * @param {Array}         carrito          - Estado actual del carrito.
   * @param {string|object} productoOrKey    - Clave o ID del producto a eliminar.
   * @returns {Array} Nuevo estado del carrito.
   */
  eliminar(carrito, productoOrKey) {
    const targetKey = this.getItemKey(productoOrKey);
    return carrito.filter(
      (item) =>
        this.getItemKey(item.producto) !== targetKey &&
        String(item.producto.id) !== String(productoOrKey)
    );
  }

  /**
   * Vacía el carrito por completo.
   *
   * @returns {Array} Carrito vacío.
   */
  vaciar() {
    return [];
  }

  /**
   * Calcula el precio total del carrito.
   * Función pura — útil para mostrar el total en la UI sin lógica adicional.
   *
   * @param {Array} carrito - Estado actual del carrito.
   * @returns {number} Suma total del carrito.
   */
  calcularTotal(carrito) {
    return carrito.reduce(
      (sum, item) => sum + item.producto.precio * item.cantidad,
      0
    );
  }

  /**
   * Devuelve la cantidad total de un producto específico en el carrito
   * (sumando todas sus variantes, por ejemplo borde normal + borde Catupiry).
   *
   * @param {Array}  carrito    - Estado actual del carrito.
   * @param {string} productoId - ID del producto a consultar.
   * @returns {number} Cantidad actual (0 si no está en el carrito).
   */
  getCantidad(carrito, productoId) {
    return carrito.reduce(
      (sum, item) =>
        String(item.producto.id) === String(productoId) ? sum + item.cantidad : sum,
      0
    );
  }
}

// Exportar como Singleton
export default new CarritoService();
