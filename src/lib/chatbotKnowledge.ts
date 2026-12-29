import { AppScreen } from '../types';

export interface ChatbotAction {
  label: string;
  screen?: AppScreen;
  filterCategory?: string;
  openTokens?: boolean;
}

export interface ChatbotAnswer {
  text: string;
  actions: ChatbotAction[];
}

interface KnowledgeEntry {
  id: string;
  keywords: string[];
  phrases?: string[];
  answer: string;
  actions: ChatbotAction[];
}

export const CHATBOT_QUICK_PROMPTS: string[] = [
  '¿Cómo publico un anuncio?',
  '¿Cómo funciona el Banco de tokens?',
  '¿Cómo uso Mi rocola personalizada?',
  '¿Dónde veo películas y tráilers?',
  '¿Dónde están los en vivos de Facebook?',
  '¿Cómo pido un mototaxi o domicilio?',
  '¿Cómo funcionan los mensajes y alertas?',
  '¿Qué juegos hay disponibles?',
];

const KNOWLEDGE_BASE: KnowledgeEntry[] = [
  {
    id: 'saludo',
    keywords: ['hola', 'buenas', 'buenos dias', 'buenas tardes', 'buenas noches', 'saludos', 'hey', 'que tal', 'ayuda', 'menu', 'empezar'],
    phrases: ['necesito ayuda', 'en que me ayudas', 'como funciona la app', 'que haces', 'quien eres'],
    answer:
      '¡Hola! Soy el asistente oficial de Vértice Vivo (La Cruz, Nariño). Conozco cada módulo, botón y atajo de la aplicación al detalle. Pregúntame por anuncios, publicaciones, mototaxis, domicilios, subastas, empeños, Banco de tokens, películas y Top 5 tráilers, Rocola MP3/Videos, Mi rocola personalizada, en vivos de Facebook, juegos, mensajes, foro, perfil o Gestor Total.',
    actions: [
      { label: 'Ir al Inicio', screen: 'home' },
      { label: 'Publicar algo', screen: 'publish' },
      { label: 'Banco de tokens', openTokens: true },
    ],
  },
  {
    id: 'tokens',
    keywords: ['token', 'tokens', 'ficha', 'fichas', 'banco', 'recargar', 'recarga', 'nequi', 'cartera', 'carteras', 'apuesta', 'apuestas', 'saldo'],
    phrases: ['banco de tokens', 'comprar tokens', 'vender tokens', 'recargar fichas'],
    answer:
      'El **Banco de tokens (fichas)** está en etapa **Próximamente**. Cuando se habilite podrás comprar y vender tokens para tus **juegos, apuestas, cambios, ventas, compras y domicilios**, recargando por **Nequi, bancos y carteras virtuales**. Puedes abrir la vista previa ahora para revisar los detalles.',
    actions: [{ label: 'Abrir Banco de tokens', openTokens: true }],
  },
  {
    id: 'publicar',
    keywords: ['publicar', 'subir', 'anuncio', 'vender', 'comprar', 'fotos', 'precio', 'categoria', 'crear'],
    phrases: ['como publico', 'subir producto', 'crear anuncio', 'vender algo'],
    answer:
      'Para publicar ve a **Publicar** (botón **+** en la barra inferior en celular o desde el Inicio). Elige la categoría (Compra y venta, Servicios, Empleo, Inmuebles, Vehículos, Campo, Eventos, Mascotas, Perdidos, etc.), selecciona si es **venta, compra o servicio**, agrega título, descripción, precio, contacto y hasta **6 fotos**. Luego pulsa publicar y quedará visible para toda la comunidad.',
    actions: [
      { label: 'Ir a Publicar', screen: 'publish' },
      { label: 'Ver Anuncios', screen: 'marketplace' },
    ],
  },
  {
    id: 'marketplace',
    keywords: ['anuncios', 'mercado', 'marketplace', 'compra', 'venta', 'ofertas', 'buscar', 'filtrar', 'calificacion', 'estrellas', 'favoritos'],
    phrases: ['compra y venta', 'ver productos', 'buscar producto'],
    answer:
      'En **Anuncios** encuentras todas las publicaciones de la comunidad en La Cruz. Puedes buscar por palabra clave, filtrar por categoría, guardar en **Favoritos**, calificar con **estrellas**, enviar una **oferta** (que también llega a la Bandeja privada del vendedor), escribir por chat interno o contactar por WhatsApp.',
    actions: [
      { label: 'Ir a Anuncios', screen: 'marketplace' },
      { label: 'Mis Favoritos', screen: 'favoritos' },
    ],
  },
  {
    id: 'rocola',
    keywords: ['rocola', 'musica', 'mp3', 'tocadisco', 'tocadiscos', 'cancion', 'canciones', 'disco', 'discos', 'youtube', 'playlist', 'audio'],
    phrases: ['mi rocola personalizada', 'rocola de videos', 'rocola mp3', 'guardar mi musica', 'subir musica'],
    answer:
      'Dentro de **Vértice Box → TocadiscosHoy** tienes **3 botones independientes**:\n• **Rocola MP3**: música en audio programada por el Gestor Total.\n• **Rocola de Videos**: videos musicales seleccionados por el Gestor Total.\n• **Mi rocola personalizada**: tu propia base de datos **privada e independiente** por usuario (nadie más ve tu música). Allí pegas links de **YouTube** o enlaces **MP3/MP4** y los guardas como audio MP3 o como video para escucharlos cuando quieras.',
    actions: [{ label: 'Abrir Rocola', screen: 'vertice_box', filterCategory: 'tocadisco' }],
  },
  {
    id: 'cine',
    keywords: ['cine', 'cinehoy', 'pelicula', 'peliculas', 'trailer', 'trailers', 'top 5', 'top cinco', 'estreno', 'cartelera', 'ver pelicula'],
    phrases: ['ver peliculas', 'top 5 de peliculas', 'subir trailer', 'vertice box'],
    answer:
      'En **Vértice Box → CineHoy** ahora hay **dos botones separados**:\n• **Películas**: cartelera completa de funciones (el Gestor Total puede agregar, editar, reordenar y eliminar películas).\n• **Trailers**: sección exclusiva del **Top 5 de películas** (el Gestor Total puede agregar, organizar y eliminar cada uno de los 5 espacios).\nAbajo también puedes dejar sugerencias de películas para la próxima programación.',
    actions: [{ label: 'Ir a CineHoy y Trailers', screen: 'vertice_box', filterCategory: 'cinehoy' }],
  },
  {
    id: 'facebook_live',
    keywords: ['facebook', 'live', 'en vivo', 'envivo', 'transmision', 'stream', 'evento', 'eventos', 'directo'],
    phrases: ['en vivos de facebook', 'transmision en vivo', 'ver en vivo', 'cargar en vivo'],
    answer:
      'Los **en vivos de Facebook** se administran dentro de **Eventos**: el Gestor Total pega el enlace de Facebook Live, escribe título y descripción y activa **Mostrar en portada principal**. Automáticamente aparece una ventana de transmisión en vivo en la **portada de Inicio** y también en Eventos para que todos la vean en directo.',
    actions: [
      { label: 'Ir a Eventos', screen: 'eventos' },
      { label: 'Ver en Portada', screen: 'home' },
    ],
  },
  {
    id: 'movilidad',
    keywords: ['mototaxi', 'moto', 'taxi', 'carrera', 'transporte', 'conductor', 'domicilio', 'domicilios', 'envio', 'paquete', 'encargo', 'camioneta', 'piaggio'],
    phrases: ['pedir mototaxi', 'pedir domicilio', 'registrar conductor', 'tarifa mototaxi'],
    answer:
      'Vértice Vivo tiene dos módulos de movilidad:\n• **Mototaxi**: directorio de conductores verificados (Mototaxi, Automóvil, Camioneta, Piaggio, Camión) con estado en vivo (activo, descansando, en viaje), mapa GPS, tarifas, documentos y ranking de carreras completadas.\n• **Domicilios**: pide encargos y envíos indicando tamaño y dirección; el pedido queda registrado en la **Bandeja** del domiciliario y abre opción de WhatsApp.',
    actions: [
      { label: 'Ir a Mototaxi', screen: 'mototaxi' },
      { label: 'Ir a Domicilios', screen: 'domicilios' },
    ],
  },
  {
    id: 'mensajes',
    keywords: ['mensaje', 'mensajes', 'bandeja', 'carta', 'cartica', 'correo', 'privado', 'notificacion', 'alerta', 'rojo', 'sin leer', 'whatsapp'],
    phrases: ['mensajes internos', 'numero rojo', 'iconos de mensajes', 'donde llegan los mensajes'],
    answer:
      'Todos los mensajes internos privados —incluyendo chats directos, ofertas y solicitudes de **ventas, empleo, campo y domicilios**— llegan a **Bandeja** y se muestran en:\n• Un **globo rojo** en la **cartica de la barra superior**.\n• La **burbuja flotante** justo encima del botón redondo del Chatbot (con la carita del remitente y respuesta rápida).\n• Un **numerito rojo en la pestaña Bandeja** y en el **ícono principal de la app** (estilo WhatsApp).\n• **Alertas en el dispositivo** cuando activas el permiso de notificaciones.',
    actions: [{ label: 'Abrir Bandeja', screen: 'mensajes' }],
  },
  {
    id: 'foro',
    keywords: ['foro', 'chat', 'publico', 'comunidad', 'vecinos', 'hablar', 'conversar', 'latinchat', '4am', 'sticker', 'stickers', 'audio', 'video'],
    phrases: ['foro y chat', 'chat en vivo', 'contador del foro', 'enviar sticker', 'pantalla completa'],
    answer:
      'En **Foro & Chat** se abre en **pantalla completa** ocultando las demás barras para que veas siempre los botones de **Stickers, Emoticons, Foto/GIF, Video corto, Audio (nota de voz)** y el campo de texto. Arriba ves solo a las personas que están dentro de la sala, puedes tocar su nombre para ver su perfil o chatear por privado, y la sala se **reinicia cada día a las 4:00 a. m. hora Colombia**.',
    actions: [{ label: 'Ir a Foro & Chat', screen: 'foro' }],
  },
  {
    id: 'juegos',
    keywords: ['juego', 'juegos', 'bingo', 'mortal', 'kombat', 'arcade', 'retro', 'carton', 'cartones', 'jugar', 'ranking', 'online', 'cpu', 'retar', 'invitacion'],
    phrases: ['juegos online', 'como jugar', 'bingo con voz', 'retar a alguien'],
    answer:
      'En **Juegos online** tienes **9 juegos** con controles retro (incluido **Bingo** con 100 cartones únicos y voz en español, y **Fighter MK 16-bit**). Además puedes ver y **retar 1v1 a cualquier persona conectada en toda la app** (aunque no esté en Juegos): ella recibe un aviso flotante para **Aprobar** o **Rechazar** y entran juntos a la misma sala.',
    actions: [{ label: 'Ir a Juegos', screen: 'juegos' }],
  },
  {
    id: 'personas_y_contacto',
    keywords: ['llamar', 'llamada', 'telefono', 'celular', 'numero', 'whatsapp', 'personas', 'activas', 'conectadas', 'linea', 'notificaciones', 'avisos'],
    phrases: ['personas activas', 'cuantas personas hay', 'llamar por celular', 'activar notificaciones'],
    answer:
      '• **Personas activas**: en la barra superior ves el número en verde con cuántas personas están dentro de la app en este momento (solo el número, sin nombres). En **Foro** ves únicamente quiénes están en la sala, y en **Juegos** puedes retar a cualquier persona conectada.\n• **Llamar o WhatsApp**: al tocar cualquier número celular en la app se abre una ventana para elegir entre **Llamar por celular**, **Abrir WhatsApp** o **Copiar número**.\n• **Notificaciones**: actívalas desde la burbuja de mensajes para recibir alertas de mensajes privados y retos.',
    actions: [
      { label: 'Ir al Inicio', screen: 'home' },
      { label: 'Ir a Juegos', screen: 'juegos' },
    ],
  },
  {
    id: 'subastas_empenos',
    keywords: ['subasta', 'subastas', 'puja', 'pujas', 'remate', 'empeno', 'empenos', 'prenderia', 'prestamo', 'interes'],
    phrases: ['como pujar', 'como funciona empenos'],
    answer:
      '• **Subastas**: participa en pujas en vivo con horario programado, incremento mínimo, ganador y confirmación del vendedor.\n• **Empeños**: prendería comunitaria con acuerdo directo, días activos configurables y plazos de 15, 30 o 60 días.',
    actions: [
      { label: 'Ir a Subastas', screen: 'subastas' },
      { label: 'Ir a Empeños', screen: 'empenos' },
    ],
  },
  {
    id: 'comercio',
    keywords: ['directorio', 'negocio', 'negocios', 'tienda', 'tiendas', 'mall', 'centro comercial', 'bolsa', 'acciones', 'tiktok', 'podcast', 'stream', 'vivo', 'envivo'],
    phrases: ['centro comercial', 'directorio comercial', 'crear tienda', 'en vivo de tienda', 'tiktok live', 'podcast de tienda'],
    answer:
      '• **Directorio**: negocios y servicios locales con ubicación, WhatsApp y contador de ventas.\n• **Centro Comercial (Mall)**: tiendas virtuales y físicas independientes con catálogo propio.\n• **En Vivos y Podcasts de Tiendas**: dentro del Centro Comercial puedes enlazar tu **TikTok Live / YouTube Live** o abrir una sala de **video/podcast en vivo** con chat, emoticones y reacciones flotantes.\n• **Bolsa (próx.)**: seguimiento referencial y avisos del gestor.',
    actions: [
      { label: 'Directorio', screen: 'directorio' },
      { label: 'Centro Comercial', screen: 'mall' },
      { label: 'Bolsa', screen: 'bolsa' },
    ],
  },
  {
    id: 'ubicacion_colombia',
    keywords: ['ubicacion', 'departamento', 'departamentos', 'municipio', 'municipios', 'ciudad', 'ciudades', 'colombia', 'gps', 'popayan', 'san pablo', 'pasto', 'cambio de ciudad'],
    phrases: ['mi ubicacion', 'cambiar de ciudad', 'otro municipio', 'otros departamentos'],
    answer:
      'Vértice Vivo está listo para extenderse a todos los **departamentos, ciudades y municipios de Colombia** con filtro y GPS.\n• Cuando el **Gestor Total** activa el botón **Mi ubicación** (inicia oculto mientras arranca La Cruz), puedes explorar cualquier municipio y ver su propia plataforma (**Vértice Vivo {Municipio}, {Departamento}**).\n• Tu cuenta queda vinculada al municipio donde te registraste para **chats, ventas y publicaciones**.',
    actions: [
      { label: 'Ir al Inicio', screen: 'home' },
      { label: 'Ir a Perfil', screen: 'perfil' },
    ],
  },
  {
    id: 'empleo_inmuebles_campo',
    keywords: ['empleo', 'trabajo', 'vacante', 'oficio', 'hoja de vida', 'inmuebles', 'casa', 'lote', 'arriendo', 'alquiler', 'permuta', 'vehiculos', 'carro', 'campo', 'cosecha', 'finca', 'cafe', 'papa'],
    phrases: ['buscar trabajo', 'alquilar casa', 'productos del campo'],
    answer:
      'Las secciones especializadas funcionan con el mismo sistema de anuncios verificados:\n• **Empleo**: vacantes y perfiles de oficios con tarifa y días laborales.\n• **Inmuebles**: venta, permuta o alquiler de casas, lotes, fincas y locales.\n• **Vehículos**: carros, motos y repuestos.\n• **Campo**: cosechas, productos agrícolas e insumos de la región.',
    actions: [
      { label: 'Empleo', screen: 'empleo' },
      { label: 'Inmuebles', screen: 'inmuebles' },
      { label: 'Vehículos', screen: 'vehiculos' },
      { label: 'Campo', screen: 'campo' },
    ],
  },
  {
    id: 'comunidad_extras',
    keywords: ['calendario', 'fecha', 'festivo', 'lugares', 'turismo', 'fotos', 'mascota', 'mascotas', 'adopcion', 'perro', 'gato', 'perdidos', 'extraviado', 'gps', 'mapa', 'farmacia', 'farmacias', 'drogueria', 'emisora', 'emisoras', 'radio'],
    phrases: ['farmacias de turno', 'objetos perdidos', 'adopta mascotas', 'lugares y fotos'],
    answer:
      'También tienes herramientas comunitarias para La Cruz:\n• **GPS**: mapa interactivo con rutas y ubicación en vivo.\n• **Farmacias de turno**: droguerías abiertas 24h con llamada y WhatsApp.\n• **Emisoras**: radio en vivo con mini reproductor y botón de silencio global.\n• **Calendario**: festivos y notas del mes.\n• **Lugares y fotos**: sitios turísticos.\n• **Adopta mascotas** y **Objetos perdidos**.',
    actions: [
      { label: 'Mapa GPS', screen: 'gps' },
      { label: 'Farmacias', screen: 'farmacias_turno' },
      { label: 'Emisoras', screen: 'emisoras' },
    ],
  },
  {
    id: 'navegacion',
    keywords: ['volver', 'atras', 'actualizar', 'recargar', 'f5', 'inicio', 'ventana', 'pantalla', 'silencio', 'sonido', 'audio', 'oscuro', 'claro', 'tema', 'instalar', 'apk', 'pwa'],
    phrases: ['boton atras', 'volver atras', 'al actualizar se devuelve', 'modo oscuro', 'instalar app'],
    answer:
      'Tips rápidos de navegación:\n• **Actualizar sin perder la ventana**: al recargar (F5) te quedas en la misma pantalla donde estabas.\n• **Botón Regresar**: regresa **una acción o una ventana atrás** (si hay una ventana abierta la cierra primero), igual que el botón atrás de tu celular.\n• **Comando de voz**: abajo a la izquierda tienes el botón **Voz** (o Alt+V) para dictar en cualquier campo y manejar toda la app por voz.\n• **Audio y tema**: arriba tienes **silencio global** y **modo claro/oscuro**.\n• **Instalar y actualizar**: pulsa **Instalar** para tenerla como app; las apps instaladas buscan y aplican automáticamente cada nueva versión publicada.',
    actions: [{ label: 'Ir al Inicio', screen: 'home' }],
  },
  {
    id: 'perfil',
    keywords: ['perfil', 'cuenta', 'avatar', 'foto de perfil', 'pago', 'pagos', 'cerrar sesion', 'salir', 'login', 'registro', 'limite', 'dos perfiles', 'presencia'],
    phrases: ['metodos de pago', 'cambiar foto', 'cerrar sesion', 'crear cuenta'],
    answer:
      'En **Perfil** actualizas tu foto, nombre, cédula, teléfono, dirección, vereda/zona, estado de presencia (activo, ausente, espera, oculto) y tus **métodos de pago** (Nequi, cuenta bancaria, llave Bre-B) para que te paguen directo. También ves tus publicaciones, favoritos, vendedores favoritos y acceso rápido a Mensajes y Juegos. Recuerda que hay un límite de **2 perfiles por dispositivo**.',
    actions: [{ label: 'Ir a Perfil', screen: 'perfil' }],
  },
  {
    id: 'gestor',
    keywords: ['gestor', 'admin', 'administrador', 'escudo', 'panel', 'control', 'moderar', 'colores', 'fuente', 'banner', 'orden', 'contable', 'eliminar'],
    phrases: ['gestor total', 'panel administrador', 'escudo de gestor'],
    answer:
      'El escudo **Gestor Total** (en la barra superior) es exclusivo del administrador autorizado. Desde ahí puedes personalizar colores, tipografía, fondos, textos y orden/visibilidad de módulos, moderar publicaciones y usuarios, administrar películas y **Top 5 tráilers**, **Rocola MP3 y Videos**, **en vivos de Facebook** (desde Eventos), revisar el libro contable y ver las estadísticas por módulo.',
    actions: [{ label: 'Abrir Gestor Total', screen: 'admin' }],
  },
  {
    id: 'acerca_de',
    keywords: ['desarrollador', 'creador', 'shneyder', 'sneider', 'sneyder', 'arcos', 'autor', 'dueño', 'dueno', 'mision', 'vision', 'objetivo', 'intencion', 'contacto'],
    phrases: ['que es vertice vivo', 'para que sirve vertice vivo', 'quien creo la app', 'quien hizo la app', 'correo del desarrollador'],
    answer:
      '**Vértice Vivo** es la plaza digital viva de **La Cruz, Nariño**: nació para **mover el dinero de forma continua dentro de la comunidad** conectando comercio, trabajo, movilidad, servicios, cultura y entretenimiento en un solo lugar.\n• **Desarrollador**: Shneyder Arcos\n• **Correo**: shneyderarcos@gmail.com\nPuedes tocar el **logo o el nombre Vértice Vivo** en la parte superior para ver la ficha completa.',
    actions: [{ label: 'Ir al Inicio', screen: 'home' }],
  },
];

function normalizeText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function answerVerticeQuestion(rawQuery: string): ChatbotAnswer {
  const q = normalizeText(rawQuery);
  if (!q) {
    return {
      text: 'Escríbeme cualquier duda sobre Vértice Vivo y te digo cómo hacerlo o te llevo directo al botón correcto.',
      actions: [
        { label: 'Publicar anuncio', screen: 'publish' },
        { label: 'Banco de tokens', openTokens: true },
        { label: 'Vértice Box', screen: 'vertice_box', filterCategory: 'cinehoy' },
      ],
    };
  }

  let bestScore = 0;
  let bestEntry: KnowledgeEntry | null = null;

  for (const entry of KNOWLEDGE_BASE) {
    let score = 0;
    if (entry.phrases) {
      for (const phrase of entry.phrases) {
        const np = normalizeText(phrase);
        if (q.includes(np)) score += 6;
      }
    }
    const tokens = q.split(' ');
    for (const kw of entry.keywords) {
      const nkw = normalizeText(kw);
      if (!nkw) continue;
      if (nkw.includes(' ')) {
        if (q.includes(nkw)) score += 4;
      } else if (tokens.includes(nkw)) {
        score += 3;
      } else if (q.includes(nkw) && nkw.length >= 4) {
        score += 1.5;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  if (bestEntry && bestScore >= 2) {
    return {
      text: bestEntry.answer,
      actions: bestEntry.actions,
    };
  }

  return {
    text:
      'No encontré una respuesta exacta para esa frase, pero conozco todo Vértice Vivo. Prueba preguntando por: **publicar**, **anuncios**, **Banco de tokens**, **películas y Top 5 tráilers**, **Rocola MP3 / videos / Mi rocola personalizada**, **en vivos de Facebook**, **mototaxi / domicilios**, **mensajes / alertas rojas**, **foro**, **juegos**, **subastas**, **empeños**, **perfil** o **Gestor Total**.',
    actions: [
      { label: 'Ir al Inicio', screen: 'home' },
      { label: 'Banco de tokens', openTokens: true },
      { label: 'Abrir Bandeja', screen: 'mensajes' },
      { label: 'Vértice Box', screen: 'vertice_box', filterCategory: 'tocadisco' },
    ],
  };
}
