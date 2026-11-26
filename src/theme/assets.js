/**
 * ADMINISTRADOR DE IMÁGENES DEL MENÚ (Assets)
 *
 * Imágenes locales importadas con require() para las pizzas y hamburguesas.
 * Para URLs externas (Unsplash), se usan strings directamente en PRODUCT_IMAGES.
 */

// --- Imágenes locales indexadas por `image_key` ---
export const LOCAL_IMAGES = {
  pizza_muzzarella: require('./products/pizza_muzzarella.jpg'),
  pizza_napolitana: require('./products/pizza_napolitana.jpg'),
  pizza_pepperoni: require('./products/pizza_pepperoni.jpg'),
  pizza_choclo: require('./products/pizza_choclo.jpg'),
  pizza_katupiry: require('./products/pizza_katupiry.jpg'),
  pizza_jyq: require('./products/pizza_jyq.png'),
};

export const APP_ICONS = {
  todos: require('./Assets/todos.png'),
  lomito: require('./Assets/lomito.png'),
  hamburguesa: require('./Assets/hamburguesa.png'),
  pizza: require('./Assets/pizza.png'),
  papas: require('./Assets/papas-fritas.png'),
  bebidas: require('./Assets/bebidas.png'),
  extras: require('./Assets/extras.png'),
  kitchen: require('./Assets/kitchen.png'),
  logout: require('./Assets/logout.png'),
  reload: require('./Assets/reload.png'),
  statistics: require('./Assets/statistics.png'),
  userDefault: require('./Assets/userDefault.png'),
  admin: require('./Assets/admin.png'),
  delivery: require('./Assets/delivery.png'),
  positiveIncoming: require('./Assets/positiveIncoming.png'),
  close: require('./Assets/close.png'),
};

export const PRODUCT_IMAGES = {
  // Categoría: Lomitos
  lomo: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=300&auto=format&fit=crop&q=80',
  sandwich: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?w=300&auto=format&fit=crop&q=80',
  sándwich: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?w=300&auto=format&fit=crop&q=80',

  // Categoría: Hamburguesas
  hamburguesa: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&auto=format&fit=crop&q=80',
  burger: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&auto=format&fit=crop&q=80',

  // Categoría: Pizzas (genérica como fallback)
  pizza: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=300&auto=format&fit=crop&q=80',

  // Categoría: Papas Fritas
  papas: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&auto=format&fit=crop&q=80',
  fritas: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300&auto=format&fit=crop&q=80',

  // Categoría: Bebidas
  coca: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=300&auto=format&fit=crop&q=80',
  gaseosa: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=300&auto=format&fit=crop&q=80',
  refresco: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=300&auto=format&fit=crop&q=80',
  bebida: 'https://images.unsplash.com/photo-1497534446932-c925b458314e?w=300&auto=format&fit=crop&q=80',
  cerveza: 'https://images.unsplash.com/photo-1608270586620-248524c67de9?w=300&auto=format&fit=crop&q=80',
  beer: 'https://images.unsplash.com/photo-1608270586620-248524c67de9?w=300&auto=format&fit=crop&q=80',
  jugo: 'https://images.unsplash.com/photo-1621506289937-a8e4df240d0b?w=300&auto=format&fit=crop&q=80',
  agua: 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?w=300&auto=format&fit=crop&q=80',

  // Categoría: Extras / Postres
  cafe: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=300&auto=format&fit=crop&q=80',
  café: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=300&auto=format&fit=crop&q=80',
  helado: 'https://images.unsplash.com/photo-1501443782907-f74122d882d3?w=300&auto=format&fit=crop&q=80',
  postre: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=300&auto=format&fit=crop&q=80',
  pollo: 'https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?w=300&auto=format&fit=crop&q=80',
  empanada: 'https://images.unsplash.com/photo-1555126634-323283e090fa?w=300&auto=format&fit=crop&q=80',
  ensalada: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=300&auto=format&fit=crop&q=80',

  // Imagen genérica por defecto
  default: 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?w=300&auto=format&fit=crop&q=80'
};

/**
 * Retorna la imagen de un producto usando únicamente `image_key` e `image_url`
 * de la tabla `productos` (sin adivinar por el nombre del plato).
 *
 * Acepta tanto el objeto `producto` completo (`getProductImage(item)`)
 * como `(image_key, image_url)`.
 *
 * Orden de prioridad:
 * 1. `image_key` en `LOCAL_IMAGES` (assets locales del proyecto) o `PRODUCT_IMAGES`.
 * 2. `image_url` (URL remota configurada en la base de datos).
 * 3. `PRODUCT_IMAGES.default`.
 *
 * @param {object|string|null} productOrKey Objeto producto ({ image_key, image_url }) o string `image_key`.
 * @param {string|null} customUrl URL opcional `image_url` cuando el primer parámetro es `image_key`.
 * @returns {number|{uri: string}} Fuente de imagen válida para `<Image source={...} />`.
 */
export const getProductImage = (productOrKey, customUrl = null) => {
  let imageKey = null;
  let imageUrl = null;

  if (productOrKey && typeof productOrKey === 'object') {
    imageKey = productOrKey.image_key;
    imageUrl = productOrKey.imagen_url || customUrl;
  } else {
    imageKey = productOrKey;
    imageUrl = customUrl;
  }

  const cleanKey = typeof imageKey === 'string' ? imageKey.trim() : '';
  const cleanUrl = typeof imageUrl === 'string' ? imageUrl.trim() : '';

  // 1. Si el usuario cargó o pegó una imagen en `image_url`, tiene prioridad
  if (cleanUrl) {
    return { uri: cleanUrl };
  }

  // 2. Si tiene `image_key`, buscar en `LOCAL_IMAGES` o `PRODUCT_IMAGES`
  if (cleanKey && LOCAL_IMAGES[cleanKey]) {
    return LOCAL_IMAGES[cleanKey];
  }

  if (cleanKey && PRODUCT_IMAGES[cleanKey]) {
    return { uri: PRODUCT_IMAGES[cleanKey] };
  }

  if (cleanKey && (/^https?:\/\//i.test(cleanKey) || /^data:image\//i.test(cleanKey))) {
    return { uri: cleanKey };
  }

  return { uri: PRODUCT_IMAGES.default };
};

/**
 * Galería de presets fotográficos gastronómicos de alta resolución para el CMS.
 */
export const FOOD_PRESET_IMAGES = [
  { label: 'Smash Simple', url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80' },
  { label: 'Smash Doble Bacon', url: 'https://images.unsplash.com/photo-1586190848861-99aa4a171e90?w=600&auto=format&fit=crop&q=80' },
  { label: 'Burger Queso & Cebolla', url: 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=600&auto=format&fit=crop&q=80' },
  { label: 'Lomito Completo', url: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=600&auto=format&fit=crop&q=80' },
  { label: 'Sándwich Especial', url: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?w=600&auto=format&fit=crop&q=80' },
  { label: 'Pizza Muzzarella', url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600&auto=format&fit=crop&q=80' },
  { label: 'Pizza Pepperoni', url: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=600&auto=format&fit=crop&q=80' },
  { label: 'Papas Fritas Clásicas', url: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=600&auto=format&fit=crop&q=80' },
  { label: 'Papas Cheddar & Bacon', url: 'https://images.unsplash.com/photo-1585109649139-366815a0d713?w=600&auto=format&fit=crop&q=80' },
  { label: 'Gaseosa / Refresco', url: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&auto=format&fit=crop&q=80' },
  { label: 'Cerveza Fría', url: 'https://images.unsplash.com/photo-1608270586620-248524c67de9?w=600&auto=format&fit=crop&q=80' },
  { label: 'Postre / Helado', url: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=600&auto=format&fit=crop&q=80' },
];

/**
 * Retorna la imagen de icono que corresponde al nombre de la categoría.
 * @param {string} name Nombre de la categoría.
 * @returns {number} Recurso local importado con require().
 */
export const getCategoryIcon = (name) => {
  if (!name) return APP_ICONS.todos;
  const normalized = name.toLowerCase();
  if (normalized.includes('todos')) return APP_ICONS.todos;
  if (normalized.includes('lomito')) return APP_ICONS.lomito;
  if (normalized.includes('hamburguesa') || normalized.includes('burger')) return APP_ICONS.hamburguesa;
  if (normalized.includes('pizza')) return APP_ICONS.pizza;
  if (normalized.includes('papas') || normalized.includes('fritas')) return APP_ICONS.papas;
  if (normalized.includes('bebida') || normalized.includes('refresco') || normalized.includes('gaseosa')) return APP_ICONS.bebidas;
  if (normalized.includes('extra') || normalized.includes('postre')) return APP_ICONS.extras;
  return APP_ICONS.todos;
};
