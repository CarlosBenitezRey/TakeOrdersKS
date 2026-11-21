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
   * Construye la variante de producto para pizzas (borde normal o borde relleno de Catupiry).
   */
  crearVariantePizza(producto, conBordeRelleno = false) {
    if (!producto) return producto;
    const precioBase = Number(producto.precioBase ?? producto.precio ?? 0);
    const precioBorde = Number(producto.precio_borde_relleno ?? 10000);
    const nombreBase = producto.nombreOriginal || producto.nombre;

    if (!conBordeRelleno) {
      return {
        ...producto,
        id: producto.id,
        cartKey: `${producto.id}__normal`,
        nombreOriginal: nombreBase,
        nombre: nombreBase,
        precioBase,
        precio: precioBase,
        conBordeRelleno: false,
        precioBorde: 0,
        bordeLabel: 'Borde normal',
      };
    }

    return {
      ...producto,
      id: producto.id,
      cartKey: `${producto.id}__borde_catupiry`,
      nombreOriginal: nombreBase,
      nombre: `${nombreBase} (Borde Catupiry)`,
      precioBase,
      precio: precioBase + precioBorde,
      conBordeRelleno: true,
      precioBorde,
      bordeLabel: 'Con borde relleno de Catupiry',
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
