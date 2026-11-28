import React, { useState, useEffect, useRef } from 'react';
import {
  QrCode, User, Play, Volume2, Square, Star, ArrowUp, ArrowDown,
  Award, Shield, Edit3, Plus, Trash2, Eye, EyeOff, CheckCircle2, ChevronLeft,
  Download, Tag, Upload, Sparkles, Users, Video, LogOut, X
} from 'lucide-react';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import PERSONAJES_INICIALES from './data/personajesIniciales.js';
import PERSONAJES_ACTUALES_INICIALES from './data/personajesActualesIniciales.js';
import getAvatarFallback from './utils/getAvatarFallback.js';
import { consultarEstadoCompartido, enviarAccionCompartida } from './utils/sharedStorage.js';

// Dirección pública fija de la aplicación desplegada en Vercel.
const URL_PUBLICA_APP = 'https://personajeshistoricos.vercel.app/';

const guardarEnAlmacenamientoLocal = (clave, valor) => {
  try {
    localStorage.setItem(clave, valor);
    return true;
  } catch (error) {
    console.error(`No se pudo guardar ${clave} en el almacenamiento local.`, error);
    return false;
  }
};

// Une el contenido guardado con los retratos oficiales actuales.
const vincularRetratosIniciales = (guardados) => {
  if (!Array.isArray(guardados)) return PERSONAJES_INICIALES;

  return PERSONAJES_INICIALES.map((personajeInicial) => {
    const personajeGuardado = guardados.find((item) => item.id === personajeInicial.id);

    // Si una ficha reutilizó su ID con otro contenido histórico, no conservar
    // los datos antiguos: deben prevalecer las fichas oficiales actualizadas.
    const conservaGuardado = personajeGuardado
      && personajeGuardado.nombre === personajeInicial.nombre;

    return conservaGuardado
      ? { ...personajeInicial, ...personajeGuardado }
      : personajeInicial;
  });
};

const vincularRetratosInicialesActuales = (guardados) => {
  if (!Array.isArray(guardados)) return PERSONAJES_ACTUALES_INICIALES;

  const oficiales = PERSONAJES_ACTUALES_INICIALES.map((personajeInicial) => {
    const personajeGuardado = guardados.find((item) =>
      item.id === personajeInicial.id && item.nombre === personajeInicial.nombre
    );

    if (!personajeGuardado) return personajeInicial;

    // Migra las rutas de retratos guardadas anteriormente. Las imágenes cargadas
    // como datos o URLs propias siguen respetándose.
    const fotoGuardada = personajeGuardado.foto || '';
    const fotoActualizada = fotoGuardada.startsWith('/personajes actuales/')
      ? personajeInicial.foto
      : fotoGuardada;

    return {
      ...personajeInicial,
      ...personajeGuardado,
      foto: fotoActualizada || personajeInicial.foto,
      resena: '',
      legado: ''
    };
  });

  const idsOficiales = new Set(PERSONAJES_ACTUALES_INICIALES.map((item) => item.id));
  const nombresOficiales = new Set(PERSONAJES_ACTUALES_INICIALES.map((item) => item.nombre));

  const fichasExtra = guardados
    .filter((item) => !idsOficiales.has(item.id) && !nombresOficiales.has(item.nombre))
    .map((item) => ({ ...item, resena: '', legado: '' }));

  return [...oficiales, ...fichasExtra];
};

const USUARIOS_INICIALES = [
  { id: 'u_admin', usuario: 'admin', clave: 'admin123', rol: 'admin', bloqueado: false },
  { id: 'u_encargado', usuario: 'encargado', clave: 'encargado123', rol: 'encargado', bloqueado: false },
  { id: 'u_editor', usuario: 'editor', clave: 'editor123', rol: 'editor', bloqueado: false }
];

const normalizarUsuariosIniciales = (guardados) => {
  if (!Array.isArray(guardados)) return USUARIOS_INICIALES;

  const cuentas = guardados.map((cuenta) => ({ bloqueado: false, ...cuenta }));
  USUARIOS_INICIALES.forEach((cuentaInicial) => {
    const existe = cuentas.some((cuenta) =>
      cuenta.id === cuentaInicial.id || cuenta.usuario.toLowerCase() === cuentaInicial.usuario
    );
    if (!existe) cuentas.push(cuentaInicial);
  });

  return cuentas;
};

export default function App() {
  // Estados persistentes
  const [personajes, setPersonajes] = useState(() => {
    const saved = localStorage.getItem('bv_personajes_v1');
    return saved ? vincularRetratosIniciales(JSON.parse(saved)) : PERSONAJES_INICIALES;
  });

  const [personajesActuales, setPersonajesActuales] = useState(() => {
    const saved = localStorage.getItem('bv_personajes_actuales_v1');
    return saved
      ? vincularRetratosInicialesActuales(JSON.parse(saved))
      : PERSONAJES_ACTUALES_INICIALES;
  });

  const [interacciones, setInteracciones] = useState(() => {
    const saved = localStorage.getItem('bv_interacciones_v1');
    return saved ? JSON.parse(saved) : [];
  });

  const [rankings, setRankings] = useState(() => {
    const saved = localStorage.getItem('bv_rankings_v1');
    return saved ? JSON.parse(saved) : [];
  });

  const [participacionActiva, setParticipacionActiva] = useState(() => {
    const saved = localStorage.getItem('bv_participacion_activa_v1');
    return saved === 'true';
  });

  const [eventoActivo, setEventoActivo] = useState(() => {
    const saved = localStorage.getItem('bv_evento_activo_v1');
    return saved ? JSON.parse(saved) : null;
  });

  const [historialEventos, setHistorialEventos] = useState(() => {
    const saved = localStorage.getItem('bv_historial_eventos_v1');
    return saved ? JSON.parse(saved) : [];
  });
  const [almacenamientoCompartido, setAlmacenamientoCompartido] = useState(false);
  const [reporteEventoId, setReporteEventoId] = useState(null);

  const [usuarios, setUsuarios] = useState(() => {
    const saved = localStorage.getItem('bv_usuarios_v1');
    return saved
      ? normalizarUsuariosIniciales(JSON.parse(saved))
      : USUARIOS_INICIALES;
  });

  const [videoUrl, setVideoUrl] = useState(() => {
    const videoGuardado = localStorage.getItem('bv_video_url_v1');

    // Migra la ruta anterior y mantiene una URL personalizada si ya fue configurada.
    if (!videoGuardado || videoGuardado === '/video-intro/video-intro.mp4') {
      return VIDEO_DEFAULT;
    }

    return videoGuardado;
  });
  const [qrInicioNoDisponible, setQrInicioNoDisponible] = useState(false);

  // Navegación del visitante: 'qr' | 'registro' | 'video' | 'galeria' | 'detalle' | 'ranking' | 'gracias'
  const [pantalla, setPantalla] = useState('qr');
  const [visitante, setVisitante] = useState('');
  const [personajeActivoId, setPersonajeActivoId] = useState(null);

  // Estados de detalle de personaje
  const [calificacion, setCalificacion] = useState(5);
  const [comentario, setComentario] = useState('');
  const [palabrasSeleccionadas, setPalabrasSeleccionadas] = useState([]);
  const [palabraPersonalizadaInput, setPalabraPersonalizadaInput] = useState('');
  const [hablando, setHablando] = useState(false);
  const [mostrarAvisoValoracion, setMostrarAvisoValoracion] = useState(false);
  const [mostrarResumenValoracion, setMostrarResumenValoracion] = useState(false);
  const [modulosVisitados, setModulosVisitados] = useState([]);
  const [personajesVistos, setPersonajesVistos] = useState([]);
  const [rankingHistoricoConfirmado, setRankingHistoricoConfirmado] = useState(false);

  // Estados de ranking final
  const [ordenRanking, setOrdenRanking] = useState([]);
  const [tipoRanking, setTipoRanking] = useState('historico');

  // Estados de Gestión (Roles: null | 'editor' | 'admin')
  const [rolGestion, setRolGestion] = useState(null);
  const [usuarioActualId, setUsuarioActualId] = useState(null);
  const [mostrarLoginModal, setMostrarLoginModal] = useState(false);
  const [usuarioInput, setUsuarioInput] = useState('');
  const [claveInput, setClaveInput] = useState('');
  const [mostrarClaveLogin, setMostrarClaveLogin] = useState(false);
  const [errorClave, setErrorClave] = useState('');
  const [tabAdmin, setTabAdmin] = useState('historicos'); // 'historicos' | 'actuales' | 'metricas' | 'comentarios' | 'config' | 'usuarios'
  const [nuevoUsuarioNombre, setNuevoUsuarioNombre] = useState('');
  const [nuevoUsuarioClave, setNuevoUsuarioClave] = useState('');
  const [nuevoUsuarioRol, setNuevoUsuarioRol] = useState('editor');
  const [mensajeUsuarios, setMensajeUsuarios] = useState('');

  // Edición/Creación de personaje
  const [editandoPersonaje, setEditandoPersonaje] = useState(null);
  const [nuevoTagInput, setNuevoTagInput] = useState('');

  // Nuevos estados para el recorrido introductorio
  const [escenaIntro, setEscenaIntro] = useState(0);
  const [narracionActiva, setNarracionActiva] = useState(false);

  const videoRef = useRef(null);

  useEffect(() => {
    if (!mostrarLoginModal) setMostrarClaveLogin(false);
  }, [mostrarLoginModal]);

  useEffect(() => {
    if (!mostrarLoginModal) return undefined;

    const cerrarConEscape = (event) => {
      if (event.key === 'Escape') {
        setMostrarLoginModal(false);
        setUsuarioInput('');
        setClaveInput('');
        setErrorClave('');
      }
    };

    window.addEventListener('keydown', cerrarConEscape);
    return () => window.removeEventListener('keydown', cerrarConEscape);
  }, [mostrarLoginModal]);

  useEffect(() => {
    if (pantalla !== 'video' || videoUrl) return;

    const escena = VIAJE_BELLA_VISTA[escenaIntro];
    if (!escena) return;

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const voz = new SpeechSynthesisUtterance(`${escena.titulo}. ${escena.texto}`);
      voz.lang = 'es-AR';
      voz.rate = 0.88;
      voz.pitch = 1;

      const voces = window.speechSynthesis.getVoices();
      const vozEspañol = voces.find((item) => item.lang.toLowerCase().startsWith('es-ar'))
        || voces.find((item) => item.lang.toLowerCase().startsWith('es'));
      if (vozEspañol) voz.voice = vozEspañol;

      voz.onstart = () => setNarracionActiva(true);
      voz.onend = () => setNarracionActiva(false);
      voz.onerror = () => setNarracionActiva(false);
      window.speechSynthesis.speak(voz);
    }

    const temporizador = setTimeout(() => {
      if (escenaIntro >= VIAJE_BELLA_VISTA.length - 1) {
        setPantalla('galeria');
      } else {
        setEscenaIntro((actual) => actual + 1);
      }
    }, 18000);

    return () => {
      clearTimeout(temporizador);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, [pantalla, escenaIntro, videoUrl]);

  // Guardar cambios en localStorage
  useEffect(() => {
    guardarEnAlmacenamientoLocal('bv_personajes_actuales_v1', JSON.stringify(personajesActuales));
  }, [personajesActuales]);

  useEffect(() => {
    guardarEnAlmacenamientoLocal('bv_personajes_v1', JSON.stringify(personajes));
  }, [personajes]);

  useEffect(() => {
    guardarEnAlmacenamientoLocal('bv_interacciones_v1', JSON.stringify(interacciones));
  }, [interacciones]);

  useEffect(() => {
    guardarEnAlmacenamientoLocal('bv_rankings_v1', JSON.stringify(rankings));
  }, [rankings]);

  useEffect(() => {
    guardarEnAlmacenamientoLocal('bv_usuarios_v1', JSON.stringify(usuarios));
  }, [usuarios]);

  useEffect(() => {
    guardarEnAlmacenamientoLocal('bv_video_url_v1', videoUrl);
  }, [videoUrl]);

  useEffect(() => {
    guardarEnAlmacenamientoLocal('bv_participacion_activa_v1', String(participacionActiva));
  }, [participacionActiva]);

  useEffect(() => {
    if (eventoActivo) {
      guardarEnAlmacenamientoLocal('bv_evento_activo_v1', JSON.stringify(eventoActivo));
    } else {
      localStorage.removeItem('bv_evento_activo_v1');
    }
  }, [eventoActivo]);

  useEffect(() => {
    guardarEnAlmacenamientoLocal('bv_historial_eventos_v1', JSON.stringify(historialEventos));
  }, [historialEventos]);

  // El estado compartido es la fuente común para visitantes y administradores.
  useEffect(() => {
    let vigente = true;
    const sincronizarEstadoCompartido = async () => {
      try {
        const estado = await consultarEstadoCompartido();
        if (!vigente || !estado.enabled) return;
        setAlmacenamientoCompartido(true);
        setParticipacionActiva(Boolean(estado.participacionActiva));
        setEventoActivo(estado.eventoActivo || null);
        setHistorialEventos(Array.isArray(estado.historialEventos) ? estado.historialEventos : []);
        setInteracciones(Array.isArray(estado.interacciones) ? estado.interacciones : []);
        setRankings(Array.isArray(estado.rankings) ? estado.rankings : []);
      } catch (error) {
        // Si la API aún no está configurada, la app conserva su modo local.
        console.warn('El almacenamiento compartido todavía no está disponible.', error);
      }
    };

    sincronizarEstadoCompartido();
    const intervalo = window.setInterval(sincronizarEstadoCompartido, 5000);
    return () => {
      vigente = false;
      window.clearInterval(intervalo);
    };
  }, []);

  /* Guardar el estado existente de participación */
  useEffect(() => {
    const savedParticipacion = localStorage.getItem('bv_participacion_activa_v1');
    if (savedParticipacion !== null) {
      setParticipacionActiva(savedParticipacion === 'true');
    }
  }, []);

  // Detener voz al cambiar de pantalla
  useEffect(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setHablando(false);
  }, [pantalla, personajeActivoId]);

  const personajesHistoricosActivos = personajes
    .filter((p) => p.activo)
    .sort((a, b) => a.orden - b.orden);

  const personajesActualesActivos = personajesActuales
    .filter((p) => p.activo)
    .sort((a, b) => a.orden - b.orden);

  const personajesActivos = [...personajesHistoricosActivos, ...personajesActualesActivos];

  const personajeSeleccionado = [...personajes, ...personajesActuales]
    .find((p) => p.id === personajeActivoId);

  // --- FUNCIONES DE VOZ (TTS) ---
  const toggleLecturaVoz = (personaje) => {
    if (!('speechSynthesis' in window)) {
      alert('Tu navegador no soporta lectura en voz alta.');
      return;
    }
    if (hablando) {
      window.speechSynthesis.cancel();
      setHablando(false);
      return;
    }

    window.speechSynthesis.cancel();
    const resenaEnVoz = personaje.resena?.trim()
      || `${personaje.nombre} es una figura vinculada a ${personaje.eje || 'la vida comunitaria de Bella Vista'}${personaje.periodo ? `, ${personaje.periodo}` : ''}.`;
    const textoCompleto = `${personaje.nombre}. ${resenaEnVoz}${personaje.legado ? ` Su legado: ${personaje.legado}` : ''}`;
    const utterance = new SpeechSynthesisUtterance(textoCompleto);
    utterance.lang = 'es-AR';
    // Un ritmo pausado y una entonación algo más amable favorecen la escucha.
    utterance.rate = 0.84;
    utterance.pitch = 1.08;

    const voces = window.speechSynthesis.getVoices();
    const vozEspañol = voces.find((item) => item.lang.toLowerCase().startsWith('es-ar'))
      || voces.find((item) => item.lang.toLowerCase().startsWith('es'));
    if (vozEspañol) utterance.voice = vozEspañol;

    utterance.onstart = () => setHablando(true);
    utterance.onend = () => setHablando(false);
    utterance.onerror = () => setHablando(false);
    window.speechSynthesis.speak(utterance);
  };

  const marcarModuloVisitado = (tipo) => {
    setModulosVisitados((actuales) =>
      actuales.includes(tipo) ? actuales : [...actuales, tipo]
    );
  };

  const ingresarModulo = (tipo) => {
    const historicosCompletos = personajesHistoricosActivos.every((p) => personajesVistos.includes(p.id));
    if (tipo === 'actual' && (!historicosCompletos || !rankingHistoricoConfirmado)) {
      setPantalla('galeria');
      alert(historicosCompletos
        ? 'Primero completa el ranking de personajes históricos.'
        : 'Primero debes recorrer todos los perfiles del módulo de personajes históricos.');
      return;
    }

    if (tipo === 'historico' && rankingHistoricoConfirmado) {
      alert('Ya completaste el módulo histórico. Continúa con personajes actuales.');
      setPantalla('galeriaActual');
      return;
    }
    setPantalla(tipo === 'actual' ? 'galeriaActual' : 'galeria');
  };

  useEffect(() => {
    if (pantalla === 'galeria' && personajesHistoricosActivos.length === 0) {
      marcarModuloVisitado('historico');
    }
    if (pantalla === 'galeriaActual' && personajesActualesActivos.length === 0) {
      marcarModuloVisitado('actual');
    }
  }, [pantalla, personajesHistoricosActivos.length, personajesActualesActivos.length]);

  // --- FUNCIONES DEL VISITANTE ---
  const handleRegistro = (e) => {
    e.preventDefault();
    setEscenaIntro(0);
    setPantalla('video');
  };

  const continuarSinNombre = () => {
    setVisitante('');
    setEscenaIntro(0);
    setPantalla('video');
  };

  const volverAlInicio = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setHablando(false);
    setVisitante('');
    setPersonajeActivoId(null);
    setEscenaIntro(0);
    setComentario('');
    setPalabrasSeleccionadas([]);
    setPalabraPersonalizadaInput('');
    setCalificacion(5);
    setMostrarResumenValoracion(false);
    setModulosVisitados([]);
    setPersonajesVistos([]);
    setRankingHistoricoConfirmado(false);
    setPantalla('qr');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const abrirDetallePersonaje = (id) => {
    const personaje = [...personajes, ...personajesActuales].find((item) => item.id === id);
    const vistosActualizados = new Set([...personajesVistos, id]);
    setPersonajesVistos([...vistosActualizados]);
    const esActual = personaje?.tipo === 'actual';
    const modulo = esActual ? personajesActualesActivos : personajesHistoricosActivos;
    if (modulo.length > 0 && modulo.every((p) => vistosActualizados.has(p.id))) {
      marcarModuloVisitado(esActual ? 'actual' : 'historico');
    }
    setPersonajeActivoId(id);
    setCalificacion(5);
    setComentario('');
    setPalabrasSeleccionadas([]);
    setPalabraPersonalizadaInput('');
    setMostrarResumenValoracion(false);
    setPantalla('detalle');
  };

  const togglePalabra = (palabra) => {
    setPalabrasSeleccionadas((prev) =>
      prev.includes(palabra) ? prev.filter((item) => item !== palabra) : [...prev, palabra]
    );
  };

  const agregarPalabraPersonalizada = () => {
    const texto = palabraPersonalizadaInput.trim().replace(/\s+/g, ' ');
    if (!texto || !personajeSeleccionado) return;
    const catalogo = personajeSeleccionado.palabras || [];
    const palabraCatalogo = catalogo.find((palabra) => palabra.toLocaleLowerCase('es') === texto.toLocaleLowerCase('es'));
    const palabra = palabraCatalogo || texto;
    setPalabrasSeleccionadas((previas) => {
      if (previas.some((item) => item.toLocaleLowerCase('es') === palabra.toLocaleLowerCase('es'))) return previas;
      const palabrasLibres = previas.filter((item) => !catalogo.includes(item));
      if (!palabraCatalogo && palabrasLibres.length >= 1) return previas;
      return [...previas, palabra];
    });
    setPalabraPersonalizadaInput('');
  };

  const enviarInteraccion = (e) => {
    e.preventDefault();
    if (!participacionActiva) {
      alert('Las valoraciones están cerradas. Espera a que un administrador o encargado inicie una nueva ronda.');
      return;
    }
    setMostrarResumenValoracion(true);
  };

  const confirmarInteraccion = async () => {
    if (!personajeSeleccionado) return;

    const nueva = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      personajeId: personajeSeleccionado.id,
      personajeNombre: personajeSeleccionado.nombre,
      visitante: visitante || 'Visitante Anónimo',
      estrellas: calificacion,
      palabras: [...palabrasSeleccionadas],
      comentario: comentario.trim(),
      fecha: new Date().toLocaleString('es-AR')
    };

    if (almacenamientoCompartido) {
      try {
        await enviarAccionCompartida('submit', {
          eventoId: eventoActivo?.id,
          kind: 'interaccion',
          payload: nueva
        });
      } catch (error) {
        alert(`No se pudo guardar tu respuesta. ${error.message}`);
        return;
      }
    }

    setInteracciones((prev) => [nueva, ...prev]);
    setComentario('');
    setPalabrasSeleccionadas([]);
    setPalabraPersonalizadaInput('');
    setCalificacion(5);
    setMostrarResumenValoracion(false);

    const esActual = personajeSeleccionado.tipo === 'actual';
    const vistosSiguientes = new Set([...personajesVistos, personajeSeleccionado.id]);
    const moduloPersonajes = esActual ? personajesActualesActivos : personajesHistoricosActivos;
    const moduloCompleto = moduloPersonajes.length > 0 && moduloPersonajes.every((p) => vistosSiguientes.has(p.id));
    if (moduloCompleto) marcarModuloVisitado(esActual ? 'actual' : 'historico');
    setPantalla(esActual ? 'galeriaActual' : 'galeria');

    setMostrarAvisoValoracion(true);
    setTimeout(() => {
      setMostrarAvisoValoracion(false);
    }, 3000);
  };

  const iniciarRankingFinal = () => {
    const esRankingActual = pantalla === 'galeriaActual';
    const moduloRequeridoCompleto = esRankingActual
      ? modulosVisitados.includes('actual')
      : modulosVisitados.includes('historico');
    if (!moduloRequeridoCompleto || (esRankingActual && !rankingHistoricoConfirmado)) {
      alert(esRankingActual
        ? 'Completa primero el recorrido y el ranking histórico.'
        : 'Recorre todos los perfiles históricos antes de ordenarlos.');
      setPantalla(esRankingActual && rankingHistoricoConfirmado ? 'galeriaActual' : 'galeria');
      return;
    }
    const personajesRanking = esRankingActual
      ? personajesActualesActivos
      : personajesHistoricosActivos;

    setTipoRanking(esRankingActual ? 'actual' : 'historico');
    setOrdenRanking(personajesRanking.map((p) => p.id));
    setPantalla('ranking');
  };

  const moverEnRanking = (index, direccion) => {
    const nuevoOrden = [...ordenRanking];
    const destino = index + direccion;
    if (destino < 0 || destino >= nuevoOrden.length) return;
    const temp = nuevoOrden[index];
    nuevoOrden[index] = nuevoOrden[destino];
    nuevoOrden[destino] = temp;
    setOrdenRanking(nuevoOrden);
  };

  const confirmarRankingFinal = async () => {
    const registroVoto = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      visitante: visitante || 'Visitante Anónimo',
      fecha: new Date().toLocaleString('es-AR'),
      tipoRanking,
      ordenIds: ordenRanking
    };

    if (almacenamientoCompartido) {
      try {
        await enviarAccionCompartida('submit', {
          eventoId: eventoActivo?.id,
          kind: 'ranking',
          payload: registroVoto
        });
      } catch (error) {
        alert(`No se pudo guardar tu ranking. ${error.message}`);
        return;
      }
    }

    setRankings((prev) => [registroVoto, ...prev]);
    if (tipoRanking === 'historico') {
      setRankingHistoricoConfirmado(true);
      setPantalla('galeriaActual');
    } else {
      setPantalla('gracias');
    }
  };

  // --- FUNCIONES DE GESTIÓN (EDITOR / ADMIN) ---
  const handleLoginRol = (e) => {
    e.preventDefault();
    const nombreNormalizado = usuarioInput.trim().toLowerCase();
    const pass = claveInput.trim();
    const cuenta = usuarios.find(
      (usuario) => usuario.usuario.toLowerCase() === nombreNormalizado && usuario.clave === pass
    );

    if (!cuenta) {
      setErrorClave('Usuario o contraseña incorrectos.');
      return;
    }

    if (cuenta.bloqueado) {
      setErrorClave('Esta cuenta está bloqueada. Contacta al administrador.');
      return;
    }

    setUsuarioActualId(cuenta.id);
    setRolGestion(cuenta.rol);
    setTabAdmin(cuenta.rol === 'encargado' || cuenta.rol === 'admin' ? 'eventos' : 'historicos');
    setMostrarLoginModal(false);
    setUsuarioInput('');
    setClaveInput('');
    setErrorClave('');
  };

  const cerrarSesionGestion = () => {
    setRolGestion(null);
    setUsuarioActualId(null);
    setMostrarLoginModal(false);
    setUsuarioInput('');
    setClaveInput('');
    setErrorClave('');
    volverAlInicio();
  };

  const iniciarNuevaRonda = async () => {
    if (rolGestion !== 'encargado' && rolGestion !== 'admin') {
      alert('No tienes permiso para iniciar eventos.');
      return;
    }

    if (participacionActiva) {
      alert('Ya hay un evento iniciado. Ciérralo antes de comenzar uno nuevo.');
      return;
    }

    const nombreSugerido = `Evento ${new Date().toLocaleString('es-AR')}`;
    const nombre = window.prompt('Nombre del evento', nombreSugerido)?.trim();
    if (!nombre) return;

    const inicio = new Date().toISOString();
    const eventoNuevo = {
      id: `evento_${Date.now()}`,
      nombre,
      inicio,
      responsableId: usuarioActualId,
      responsable: usuarioActual?.usuario || 'Usuario'
    };

    if (almacenamientoCompartido) {
      try {
        await enviarAccionCompartida('start', { evento: eventoNuevo });
      } catch (error) {
        alert(`No se pudo iniciar el evento compartido. ${error.message}`);
        return;
      }
    }

    setInteracciones([]);
    setRankings([]);
    setEventoActivo(eventoNuevo);
    setParticipacionActiva(true);
  };

  const cerrarRonda = async () => {
    if (rolGestion !== 'encargado' && rolGestion !== 'admin') {
      alert('No tienes permiso para cerrar eventos.');
      return;
    }

    if (!participacionActiva || !eventoActivo) {
      alert('No hay ningún evento iniciado.');
      return;
    }
    if (!window.confirm('¿Cerrar el evento? Se guardará su reporte y las validaciones volverán a cero.')) return;

    const ahora = new Date().toISOString();
    const eventoCerrado = {
      ...eventoActivo,
      cierre: ahora,
      cerradoPorId: usuarioActualId,
      cerradoPor: usuarioActual?.usuario || 'Usuario',
      personajes: [...personajesHistoricosActivos, ...personajesActualesActivos].map(({ id, nombre, tipo, palabras }) => ({
        id, nombre, tipo: tipo === 'actual' ? 'actual' : 'historico', palabras: [...(palabras || [])]
      })),
      interacciones: interacciones.map((item) => ({ ...item, palabras: [...(item.palabras || [])] })),
      rankings: rankings.map((item) => ({ ...item, ordenIds: [...(item.ordenIds || [])] }))
    };

    if (almacenamientoCompartido) {
      try {
        const resultado = await enviarAccionCompartida('close', {
          detalle: {
            cierre: ahora,
            cerradoPorId: usuarioActualId,
            cerradoPor: usuarioActual?.usuario || 'Usuario',
            personajes: eventoCerrado.personajes
          }
        });
        setHistorialEventos(resultado.historialEventos || [resultado.eventoCerrado, ...historialEventos]);
        setInteracciones([]);
        setRankings([]);
        setParticipacionActiva(false);
        setEventoActivo(null);
        return;
      } catch (error) {
        alert(`No se pudo guardar el evento compartido; la ronda sigue activa. ${error.message}`);
        return;
      }
    }

    // Guardar antes de limpiar la ronda: si el navegador no puede persistir el
    // reporte (por ejemplo, por falta de espacio), dejamos el evento activo.
    const historialActualizado = [eventoCerrado, ...historialEventos];
    if (!guardarEnAlmacenamientoLocal('bv_historial_eventos_v1', JSON.stringify(historialActualizado))) {
      alert('No se pudo guardar el evento en este dispositivo. Libera espacio del navegador e inténtalo de nuevo.');
      return;
    }

    setHistorialEventos(historialActualizado);
    setInteracciones([]);
    setRankings([]);
    setParticipacionActiva(false);
    setEventoActivo(null);
  };

  const usuarioActual = usuarios.find((usuario) => usuario.id === usuarioActualId);

  const crearUsuario = (e) => {
    e.preventDefault();
    const nombre = nuevoUsuarioNombre.trim();
    const nombreNormalizado = nombre.toLowerCase();
    if (usuarios.some((usuario) => usuario.usuario.toLowerCase() === nombreNormalizado)) {
      setMensajeUsuarios('Ese nombre de usuario ya está en uso.');
      return;
    }
    if (nuevoUsuarioClave.trim().length < 6) {
      setMensajeUsuarios('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setUsuarios((actuales) => [
      ...actuales,
      {
        id: `u_${Date.now()}`,
        usuario: nombre,
        clave: nuevoUsuarioClave.trim(),
        rol: nuevoUsuarioRol,
        bloqueado: false
      }
    ]);
    setNuevoUsuarioNombre('');
    setNuevoUsuarioClave('');
    setNuevoUsuarioRol('editor');
    setMensajeUsuarios(`Se creó el usuario ${nombre}.`);
  };

  const cambiarRolUsuario = (usuarioId, nuevoRol) => {
    if (usuarioId === usuarioActualId) {
      setMensajeUsuarios('No puedes cambiar el rol de la cuenta con la que has iniciado sesión.');
      return;
    }
    const usuario = usuarios.find((item) => item.id === usuarioId);
    if (usuario?.rol === 'admin' && nuevoRol !== 'admin' && usuarios.filter((item) => item.rol === 'admin').length === 1) {
      setMensajeUsuarios('Debe quedar al menos un administrador.');
      return;
    }
    setUsuarios((actuales) => actuales.map((item) => item.id === usuarioId ? { ...item, rol: nuevoRol } : item));
    setMensajeUsuarios('Se actualizó el rol del usuario.');
  };

  const eliminarUsuario = (usuarioId) => {
    if (usuarioId === usuarioActualId) {
      setMensajeUsuarios('No puedes eliminar la cuenta con la que has iniciado sesión.');
      return;
    }
    const usuario = usuarios.find((item) => item.id === usuarioId);
    if (usuario?.rol === 'admin' && usuarios.filter((item) => item.rol === 'admin').length === 1) {
      setMensajeUsuarios('Debe quedar al menos un administrador.');
      return;
    }
    if (window.confirm(`¿Eliminar el usuario ${usuario?.usuario}?`)) {
      setUsuarios((actuales) => actuales.filter((item) => item.id !== usuarioId));
      setMensajeUsuarios(`Se eliminó el usuario ${usuario?.usuario}.`);
    }
  };

  const alternarBloqueoUsuario = (usuarioId) => {
    if (usuarioId === usuarioActualId) {
      setMensajeUsuarios('No puedes bloquear la cuenta con la que has iniciado sesión.');
      return;
    }
    const usuario = usuarios.find((item) => item.id === usuarioId);
    setUsuarios((actuales) => actuales.map((item) =>
      item.id === usuarioId ? { ...item, bloqueado: !item.bloqueado } : item
    ));
    setMensajeUsuarios(`${usuario?.usuario} fue ${usuario?.bloqueado ? 'desbloqueado' : 'bloqueado'}.`);
  };

  const iniciarNuevoPersonaje = (tipo = 'historico') => {
    setEditandoPersonaje({
      id: tipo === 'actual' ? `a_${Date.now()}` : `p_${Date.now()}`,
      tipo,
      orden: tipo === 'actual' ? personajesActuales.length + 1 : personajes.length + 1,
      nombre: '',
      eje: '',
      periodo: tipo === 'actual' ? '2026–presente' : '',
      foto: '',
      resena: '',
      legado: '',
      palabras: ['Identidad', 'Historia', 'Bella Vista'],
      activo: true,
      esNuevo: true
    });
    setNuevoTagInput('');
  };

  const editarPersonaje = (personaje, tipo = 'historico') => {
    setEditandoPersonaje({
      ...personaje,
      tipo,
      esNuevo: false,
      palabras: Array.isArray(personaje.palabras) ? personaje.palabras : []
    });
  };

  const handleSubirImagen = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const bitmap = await createImageBitmap(file);
      const maxDimension = 900;
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No se pudo preparar la imagen.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();

      // WebP mantiene buena calidad con archivos pequeños, adecuados para localStorage.
      const dataUrl = canvas.toDataURL('image/webp', 0.72);
      if (dataUrl.length > 450_000) throw new Error('La imagen sigue siendo demasiado pesada.');
      setEditandoPersonaje((prev) => (prev ? { ...prev, foto: dataUrl } : prev));
    } catch (error) {
      console.error('No se pudo cargar la imagen del personaje.', error);
      window.alert('No se pudo cargar esta imagen. Prueba con una imagen JPG o PNG más pequeña.');
    } finally {
      e.target.value = '';
    }
  };

  const guardarPersonaje = (e) => {
    e.preventDefault();
    if (!editandoPersonaje.nombre.trim()) return;

    const esActual = editandoPersonaje.tipo === 'actual';
    const { esNuevo, ...limpio } = editandoPersonaje;

    if (esActual) {
      if (editandoPersonaje.esNuevo) {
        setPersonajesActuales((prev) => [...prev, limpio]);
      } else {
        setPersonajesActuales((prev) => prev.map((p) => (p.id === limpio.id ? limpio : p)));
      }
    } else if (editandoPersonaje.esNuevo) {
      setPersonajes((prev) => [...prev, limpio]);
    } else {
      setPersonajes((prev) => prev.map((p) => (p.id === limpio.id ? limpio : p)));
    }
    setEditandoPersonaje(null);
  };

  const eliminarPersonaje = (id, tipo = 'historico') => {
    if (window.confirm('¿Seguro que deseas eliminar definitivamente este personaje?')) {
      if (tipo === 'actual') setPersonajesActuales((prev) => prev.filter((p) => p.id !== id));
      else setPersonajes((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const toggleActivoPersonaje = (id, tipo = 'historico') => {
    if (tipo === 'actual') {
      setPersonajesActuales((prev) => prev.map((p) => (p.id === id ? { ...p, activo: !p.activo } : p)));
    } else {
      setPersonajes((prev) => prev.map((p) => (p.id === id ? { ...p, activo: !p.activo } : p)));
    }
  };

  const eliminarComentario = (id) => {
    setInteracciones((prev) => prev.filter((item) => item.id !== id));
  };

  // --- CÁLCULO DE MÉTRICAS ---
  const calcularMetricas = () => {
    const totalPersonajes = personajesActivos.length;
    return personajesActivos
      .map((p) => {
        const ints = interacciones.filter((i) => i.personajeId === p.id);
        const promedioEstrellas =
          ints.length > 0
            ? (ints.reduce((acc, cur) => acc + cur.estrellas, 0) / ints.length).toFixed(1)
            : '0.0';

        // Puntaje Borda según posición en rankings finales
        let puntosRanking = 0;
        let mencionesTop1 = 0;
        rankings.forEach((r) => {
          const pos = r.ordenIds.indexOf(p.id);
          if (pos !== -1) {
            puntosRanking += Math.max(1, totalPersonajes - pos);
            if (pos === 0) mencionesTop1 += 1;
          }
        });

        // Conteo de palabras relacionadas
        const conteoPalabras = {};
        ints.forEach((i) => {
          (i.palabras || []).forEach((w) => {
            conteoPalabras[w] = (conteoPalabras[w] || 0) + 1;
          });
        });

        return {
          ...p,
          cantidadComentarios: ints.length,
          promedioEstrellas: parseFloat(promedioEstrellas),
          puntosRanking,
          mencionesTop1,
          conteoPalabras
        };
      })
      .sort((a, b) => b.puntosRanking - a.puntosRanking || b.promedioEstrellas - a.promedioEstrellas);
  };

  // --- EXPORTACIÓN A EXCEL (.XLSX) CON GRÁFICO NATIVO ---
  const calcularReporteEvento = (evento) => {
    if (!evento) return [];
    const roster = evento.personajes?.length
      ? evento.personajes
      : [...personajesHistoricosActivos, ...personajesActualesActivos].map((p) => ({
        id: p.id, nombre: p.nombre, tipo: p.tipo === 'actual' ? 'actual' : 'historico', palabras: p.palabras || []
      }));
    const interaccionesEvento = evento.interacciones || [];
    const rankingsEvento = evento.rankings || [];

    return roster.map((p) => {
      const comentarios = interaccionesEvento.filter((item) => item.personajeId === p.id);
      const conteoPalabras = Object.fromEntries((p.palabras || []).map((palabra) => [palabra, 0]));
      comentarios.forEach((item) => (item.palabras || []).forEach((palabra) => {
        conteoPalabras[palabra] = (conteoPalabras[palabra] || 0) + 1;
      }));
      const rankingsModulo = rankingsEvento.filter((ranking) =>
        (ranking.tipoRanking === 'actual' ? 'actual' : 'historico') === p.tipo
        && Array.isArray(ranking.ordenIds) && ranking.ordenIds.includes(p.id)
      );
      const posiciones = rankingsModulo.map((ranking) => ranking.ordenIds.indexOf(p.id) + 1);
      const comentariosConTexto = comentarios.filter((item) => item.comentario?.trim());
      const comentarioDestacado = [...comentariosConTexto].sort((a, b) =>
        b.comentario.trim().split(/\s+/).length - a.comentario.trim().split(/\s+/).length
      )[0] || null;

      return {
        ...p,
        cantidadValoraciones: comentarios.length,
        promedioEstrellas: comentarios.length
          ? comentarios.reduce((total, item) => total + Number(item.estrellas || 0), 0) / comentarios.length
          : null,
        conteoPalabras,
        palabrasOrdenadas: Object.entries(conteoPalabras).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')),
        comentarios,
        comentarioDestacado,
        promedioRanking: posiciones.length
          ? posiciones.reduce((total, posicion) => total + posicion, 0) / posiciones.length
          : null,
        cantidadRankings: posiciones.length
      };
    });
  };

  const exportarReporteEvento = async (evento) => {
    const reporte = calcularReporteEvento(evento);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Muestra Histórica Bella Vista';
    workbook.created = new Date();
    const colorEncabezado = 'FF173A56';
    const estiloEncabezado = (sheet) => {
      sheet.getRow(1).height = 28;
      sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colorEncabezado } };
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.autoFilter = { from: 'A1', to: `${String.fromCharCode(64 + sheet.columnCount)}1` };
    };

    const wsDashboard = workbook.addWorksheet('Gráficos');
    wsDashboard.mergeCells('A1:Q1');
    wsDashboard.getCell('A1').value = `Resultados del evento: ${evento.nombre}`;
    wsDashboard.getCell('A1').font = { size: 18, bold: true, color: { argb: 'FFFFFFFF' } };
    wsDashboard.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colorEncabezado } };
    wsDashboard.getRow(1).height = 34;
    wsDashboard.mergeCells('A2:Q2');
    wsDashboard.getCell('A2').value = 'Valoraciones y puestos promedio separados por módulo. En ranking, un puesto menor indica una mejor posición.';
    wsDashboard.getCell('A2').font = { italic: true, color: { argb: 'FF475569' } };
    wsDashboard.getRow(2).height = 24;
    wsDashboard.columns = Array.from({ length: 17 }, () => ({ width: 12 }));
    wsDashboard.views = [{ showGridLines: false, zoomScale: 85 }];

    const wsResumen = workbook.addWorksheet('Resumen');
    wsResumen.columns = [
      { header: 'Módulo', key: 'modulo', width: 18 },
      { header: 'Personaje', key: 'nombre', width: 38 },
      { header: 'Promedio de valoración (0–5)', key: 'estrellas', width: 26 },
      { header: 'Valoraciones', key: 'votos', width: 16 },
      { header: 'Promedio de puesto en ranking', key: 'ranking', width: 30 },
      { header: 'Rankings recibidos', key: 'rankings', width: 20 },
      { header: 'Palabra más votada', key: 'palabra', width: 28 },
      { header: 'Votos de la palabra principal', key: 'palabraVotos', width: 28 },
      { header: 'Comentarios', key: 'comentarios', width: 16 },
      { header: 'Comentario destacado', key: 'destacado', width: 60 },
      { header: 'Todas las palabras y votos', key: 'palabrasDetalle', width: 48 },
      { header: 'Todos los comentarios', key: 'comentariosDetalle', width: 72 }
    ];
    reporte.forEach((p) => wsResumen.addRow({
      modulo: p.tipo === 'actual' ? 'Actuales' : 'Históricos', nombre: p.nombre,
      estrellas: p.promedioEstrellas === null ? null : Number(p.promedioEstrellas.toFixed(2)),
      votos: p.cantidadValoraciones,
      ranking: p.promedioRanking === null ? null : Number(p.promedioRanking.toFixed(2)),
      rankings: p.cantidadRankings, palabra: p.palabrasOrdenadas[0]?.[1] > 0 ? p.palabrasOrdenadas[0][0] : 'Sin votos',
      palabraVotos: p.palabrasOrdenadas[0]?.[1] || 0, comentarios: p.comentarios.length,
      destacado: p.comentarioDestacado?.comentario || 'Sin comentarios escritos',
      palabrasDetalle: p.palabrasOrdenadas.map(([palabra, votos]) => `${palabra}: ${votos}`).join('\n'),
      comentariosDetalle: p.comentarios.map((item) => `${item.visitante || 'Visitante anónimo'} · ${item.fecha || ''}${p.comentarioDestacado?.id === item.id ? ' · DESTACADO' : ''}\n${item.comentario || 'Sin comentario escrito'}`).join('\n\n') || 'Sin comentarios'
    }));
    estiloEncabezado(wsResumen);
    ['destacado', 'palabrasDetalle', 'comentariosDetalle'].forEach((columna) => {
      wsResumen.getColumn(columna).alignment = { wrapText: true, vertical: 'top' };
    });
    wsResumen.eachRow((row, rowNumber) => { if (rowNumber > 1 && rowNumber % 2 === 0) row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F6F8' } }; });

    const wsPalabras = workbook.addWorksheet('Palabras');
    wsPalabras.columns = [
      { header: 'Módulo', key: 'modulo', width: 18 }, { header: 'Personaje', key: 'personaje', width: 38 },
      { header: 'Palabra', key: 'palabra', width: 32 }, { header: 'Votos', key: 'votos', width: 14 }
    ];
    reporte.forEach((p) => p.palabrasOrdenadas.forEach(([palabra, votos]) => wsPalabras.addRow({
      modulo: p.tipo === 'actual' ? 'Actuales' : 'Históricos', personaje: p.nombre, palabra, votos
    })));
    estiloEncabezado(wsPalabras);

    const wsComentarios = workbook.addWorksheet('Comentarios');
    wsComentarios.columns = [
      { header: 'Módulo', key: 'modulo', width: 18 }, { header: 'Personaje', key: 'personaje', width: 34 },
      { header: 'Visitante', key: 'visitante', width: 24 }, { header: 'Fecha', key: 'fecha', width: 24 },
      { header: 'Estrellas', key: 'estrellas', width: 13 }, { header: 'Palabras elegidas', key: 'palabras', width: 42 },
      { header: 'Comentario', key: 'comentario', width: 64 }, { header: 'Destacado', key: 'destacado', width: 14 }
    ];
    reporte.forEach((p) => p.comentarios.forEach((item) => wsComentarios.addRow({
      modulo: p.tipo === 'actual' ? 'Actuales' : 'Históricos', personaje: p.nombre,
      visitante: item.visitante, fecha: item.fecha, estrellas: item.estrellas,
      palabras: (item.palabras || []).join(', '), comentario: item.comentario || '',
      destacado: p.comentarioDestacado?.id === item.id ? 'Sí' : ''
    })));
    estiloEncabezado(wsComentarios);
    wsComentarios.getColumn('comentario').alignment = { wrapText: true, vertical: 'top' };

    const wsOrden = workbook.addWorksheet('Orden promedio');
    wsOrden.columns = [
      { header: 'Módulo', key: 'modulo', width: 22 }, { header: 'Puesto promedio', key: 'promedio', width: 20 },
      { header: 'Personaje para gráfico', key: 'etiqueta', width: 44 }, { header: 'Personaje', key: 'personaje', width: 38 },
      { header: 'Rankings recibidos', key: 'rankings', width: 20 }
    ];
    ['actual', 'historico'].forEach((tipo) => {
      reporte.filter((p) => p.tipo === tipo && p.promedioRanking !== null)
        .sort((a, b) => a.promedioRanking - b.promedioRanking)
        .forEach((p, index) => wsOrden.addRow({
          modulo: tipo === 'actual' ? 'Personajes actuales' : 'Personajes históricos',
          promedio: Number(p.promedioRanking.toFixed(2)),
          etiqueta: `${tipo === 'actual' ? 'Actuales' : 'Históricos'} · #${index + 1} ${p.nombre}`,
          personaje: p.nombre, rankings: p.cantidadRankings
        }));
    });
    estiloEncabezado(wsOrden);

    const wsDatosGraficos = workbook.addWorksheet('Datos gráficos');
    wsDatosGraficos.columns = [
      { header: 'Actuales · personaje', key: 'nombreActual', width: 36 },
      { header: 'Actuales · promedio estrellas', key: 'estrellasActual', width: 28 },
      { header: 'Históricos · personaje', key: 'nombreHistorico', width: 36 },
      { header: 'Históricos · promedio estrellas', key: 'estrellasHistorico', width: 30 },
      { header: 'Actuales · personaje (ranking)', key: 'nombreRankingActual', width: 42 },
      { header: 'Actuales · puesto promedio', key: 'rankingActual', width: 26 },
      { header: 'Históricos · personaje (ranking)', key: 'nombreRankingHistorico', width: 44 },
      { header: 'Históricos · puesto promedio', key: 'rankingHistorico', width: 28 }
    ];
    const personajesActualesReporte = reporte.filter((p) => p.tipo === 'actual');
    const personajesHistoricosReporte = reporte.filter((p) => p.tipo !== 'actual');
    const porEstrellas = (lista) => [...lista].sort((a, b) => (b.promedioEstrellas ?? -1) - (a.promedioEstrellas ?? -1));
    const porPuesto = (lista) => [...lista].sort((a, b) => (a.promedioRanking ?? Infinity) - (b.promedioRanking ?? Infinity));
    const graficosPorModulo = {
      actualEstrellas: porEstrellas(personajesActualesReporte),
      historicoEstrellas: porEstrellas(personajesHistoricosReporte),
      actualRanking: porPuesto(personajesActualesReporte),
      historicoRanking: porPuesto(personajesHistoricosReporte)
    };
    const filasDatosGraficos = Math.max(1, ...Object.values(graficosPorModulo).map((items) => items.length));
    for (let index = 0; index < filasDatosGraficos; index += 1) {
      const actualEstrellas = graficosPorModulo.actualEstrellas[index];
      const historicoEstrellas = graficosPorModulo.historicoEstrellas[index];
      const actualRanking = graficosPorModulo.actualRanking[index];
      const historicoRanking = graficosPorModulo.historicoRanking[index];
      wsDatosGraficos.addRow({
        nombreActual: actualEstrellas?.nombre || '', estrellasActual: actualEstrellas?.promedioEstrellas,
        nombreHistorico: historicoEstrellas?.nombre || '', estrellasHistorico: historicoEstrellas?.promedioEstrellas,
        nombreRankingActual: actualRanking?.nombre || '', rankingActual: actualRanking?.promedioRanking,
        nombreRankingHistorico: historicoRanking?.nombre || '', rankingHistorico: historicoRanking?.promedioRanking
      });
    }
    estiloEncabezado(wsDatosGraficos);

    const rawBuffer = await workbook.xlsx.writeBuffer();
    const zip = await JSZip.loadAsync(rawBuffer);
    const totalFilas = filasDatosGraficos + 1;
    const crearGrafico = (titulo, columnaNombre, columnaValor, color, id, escalaEstrellas = false) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${titulo}</a:t></a:r></a:p></c:rich></c:tx></c:title><c:plotArea><c:layout/><c:barChart><c:barDir val="bar"/><c:grouping val="clustered"/><c:gapWidth val="55"/><c:ser><c:idx val="${id}"/><c:order val="${id}"/><c:tx><c:strRef><c:f>'Datos gráficos'!$${columnaValor}$1</c:f></c:strRef></c:tx><c:spPr><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></c:spPr><c:dLbls><c:numFmt formatCode="0.00" sourceLinked="0"/><c:showVal val="1"/></c:dLbls><c:cat><c:strRef><c:f>'Datos gráficos'!$${columnaNombre}$2:$${columnaNombre}$${totalFilas}</c:f></c:strRef></c:cat><c:val><c:numRef><c:f>'Datos gráficos'!$${columnaValor}$2:$${columnaValor}$${totalFilas}</c:f></c:numRef></c:val></c:ser><c:axId val="${100 + id}"/><c:axId val="${200 + id}"/></c:barChart><c:catAx><c:axId val="${100 + id}"/><c:scaling><c:orientation val="maxMin"/></c:scaling><c:axPos val="l"/><c:crossAx val="${200 + id}"/></c:catAx><c:valAx><c:axId val="${200 + id}"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/>${escalaEstrellas ? '<c:max val="5"/>' : ''}</c:scaling><c:axPos val="b"/><c:crossAx val="${100 + id}"/></c:valAx></c:plotArea></c:chart></c:chartSpace>`;
    const anchor = (id, col, row) => `<xdr:twoCellAnchor><xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${col + 7}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row + 18}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id + 1}" name="ReporteGrafico${id + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${id}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
    const graficos = [
      crearGrafico('Valoración promedio · personajes actuales (0 a 5)', 'A', 'B', '168AAD', 0, true),
      crearGrafico('Valoración promedio · personajes históricos (0 a 5)', 'C', 'D', '1B998B', 1, true),
      crearGrafico('Puesto promedio · personajes actuales (menor es mejor)', 'E', 'F', 'F4A261', 2),
      crearGrafico('Puesto promedio · personajes históricos (menor es mejor)', 'G', 'H', '457B9D', 3)
    ];
    graficos.forEach((grafico, index) => zip.file(`xl/charts/chart${index + 1}.xml`, grafico));
    zip.file('xl/drawings/drawing1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${anchor(0, 0, 3)}${anchor(1, 9, 3)}${anchor(2, 0, 22)}${anchor(3, 9, 22)}</xdr:wsDr>`);
    const chartRels = graficos.map((_, index) => `<Relationship Id="rId${index}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${index + 1}.xml"/>`).join('');
    zip.file('xl/drawings/_rels/drawing1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${chartRels}</Relationships>`);
    let sheetXml = await zip.file('xl/worksheets/sheet1.xml').async('string');
    sheetXml = sheetXml.replace('</worksheet>', '<drawing r:id="rIdChart"/></worksheet>');
    zip.file('xl/worksheets/sheet1.xml', sheetXml);
    zip.file('xl/worksheets/_rels/sheet1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdChart" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>`);
    let types = await zip.file('[Content_Types].xml').async('string');
    types = types.replace('</Types>', `${graficos.map((_, index) => `<Override PartName="/xl/charts/chart${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`).join('')}<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
    zip.file('[Content_Types].xml', types);
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Reporte_${evento.nombre.replace(/[^a-z0-9_-]/gi, '_')}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const imprimirReporteEvento = () => {
    const reporteOriginal = document.getElementById('reporte-evento-imprimible');
    if (!reporteOriginal) return;
    const reporteClonado = reporteOriginal.cloneNode(true);
    reporteClonado.id = 'reporte-evento-pdf-clon';
    document.body.appendChild(reporteClonado);
    document.body.classList.add('imprimiendo-reporte-evento');
    const limpiar = () => {
      document.body.classList.remove('imprimiendo-reporte-evento');
      reporteClonado.remove();
      window.removeEventListener('afterprint', limpiar);
    };
    window.addEventListener('afterprint', limpiar);
    window.print();
    window.setTimeout(limpiar, 60000);
  };

  const exportarExcelConGrafico = async () => {
    const metricas = calcularMetricas();
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Muestra Histórica Bella Vista';
    workbook.created = new Date();

    // HOJA 1: Ranking y Gráfico
    const wsRanking = workbook.addWorksheet('Ranking y Gráfico');
    wsRanking.columns = [
      { header: 'Puesto', key: 'puesto', width: 10 },
      { header: 'Personaje Histórico', key: 'nombre', width: 38 },
      { header: 'Puntaje Relevancia', key: 'puntos', width: 20 },
      { header: 'Votos Puesto #1', key: 'top1', width: 18 },
      { header: 'Promedio Estrellas', key: 'estrellas', width: 20 },
      { header: 'Total Interacciones', key: 'comentarios', width: 20 }
    ];

    wsRanking.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    wsRanking.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF5C4934' }
    };

    metricas.forEach((m, idx) => {
      wsRanking.addRow({
        puesto: idx + 1,
        nombre: m.nombre,
        puntos: m.puntosRanking,
        top1: m.mencionesTop1,
        estrellas: m.promedioEstrellas,
        comentarios: m.cantidadComentarios
      });
    });

    // HOJA 2: Palabras Relacionadas
    const wsPalabras = workbook.addWorksheet('Palabras Relacionadas');
    wsPalabras.columns = [
      { header: 'Personaje', key: 'personaje', width: 36 },
      { header: 'Palabra Relacionada', key: 'palabra', width: 26 },
      { header: 'Veces Señalada', key: 'cantidad', width: 18 }
    ];
    wsPalabras.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    wsPalabras.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF7A654D' }
    };

    metricas.forEach((m) => {
      const entries = Object.entries(m.conteoPalabras);
      if (entries.length === 0) {
        m.palabras.forEach((w) => {
          wsPalabras.addRow({ personaje: m.nombre, palabra: w, cantidad: 0 });
        });
      } else {
        entries
          .sort((a, b) => b[1] - a[1])
          .forEach(([palabra, cantidad]) => {
            wsPalabras.addRow({ personaje: m.nombre, palabra, cantidad });
          });
      }
    });

    // HOJA 3: Comentarios Detallados
    const wsComentarios = workbook.addWorksheet('Comentarios Visitantes');
    wsComentarios.columns = [
      { header: 'Fecha', key: 'fecha', width: 22 },
      { header: 'Visitante', key: 'visitante', width: 24 },
      { header: 'Personaje', key: 'personaje', width: 34 },
      { header: 'Estrellas', key: 'estrellas', width: 12 },
      { header: 'Palabras Señaladas', key: 'palabras', width: 34 },
      { header: 'Comentario', key: 'comentario', width: 50 }
    ];
    wsComentarios.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    wsComentarios.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF5C4934' }
    };

    interacciones.forEach((item) => {
      wsComentarios.addRow({
        fecha: item.fecha,
        visitante: item.visitante,
        personaje: item.personajeNombre,
        estrellas: item.estrellas,
        palabras: (item.palabras || []).join(', '),
        comentario: item.comentario
      });
    });

    // Generar buffer base con ExcelJS e inyectar gráfico de barras nativo con JSZip
    const rawBuffer = await workbook.xlsx.writeBuffer();
    const zip = await JSZip.loadAsync(rawBuffer);
    const totalFilas = metricas.length + 1;

    const chartXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:chart>
    <c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Puntaje de Relevancia por Personaje - Bella Vista</a:t></a:r></a:p></c:rich></c:tx></c:title>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="bar"/>
        <c:grouping val="clustered"/>
        <c:ser>
          <c:idx val="0"/><c:order val="0"/>
          <c:tx><c:strRef><c:f>'Ranking y Gráfico'!$C$1</c:f></c:strRef></c:tx>
          <c:spPr><a:solidFill><a:srgbClr val="8C6D46"/></a:solidFill></c:spPr>
          <c:cat><c:strRef><c:f>'Ranking y Gráfico'!$B$2:$B$${totalFilas}</c:f></c:strRef></c:cat>
          <c:val><c:numRef><c:f>'Ranking y Gráfico'!$C$2:$C$${totalFilas}</c:f></c:numRef></c:val>
        </c:ser>
        <c:axId val="111111"/><c:axId val="222222"/>
      </c:barChart>
      <c:catAx><c:axId val="111111"/><c:scaling><c:orientation val="maxMin"/></c:scaling><c:axPos val="l"/><c:crossAx val="222222"/></c:catAx>
      <c:valAx><c:axId val="222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="b"/><c:crossAx val="111111"/></c:valAx>
    </c:plotArea>
  </c:chart>
</c:chartSpace>`;

    const drawingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <xdr:twoCellAnchor>
    <xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${totalFilas + 2}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:to><xdr:col>6</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${totalFilas + 22}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="GraficoRelevancia"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>
      <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
      <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId1"/></a:graphicData></a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>
</xdr:wsDr>`;

    const drawingRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/>
</Relationships>`;

    zip.file('xl/charts/chart1.xml', chartXml);
    zip.file('xl/drawings/drawing1.xml', drawingXml);
    zip.file('xl/drawings/_rels/drawing1.xml.rels', drawingRelsXml);
    let sheet1Xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
    if (!sheet1Xml.includes('<drawing')) {
      sheet1Xml = sheet1Xml.replace('</worksheet>', '<drawing r:id="rIdChart"/></worksheet>');
      zip.file('xl/worksheets/sheet1.xml', sheet1Xml);
    }

    const sheet1RelsPath = 'xl/worksheets/_rels/sheet1.xml.rels';
    let sheet1Rels = zip.file(sheet1RelsPath)
      ? await zip.file(sheet1RelsPath).async('string')
      : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
    sheet1Rels = sheet1Rels.replace(
      '</Relationships>',
      '<Relationship Id="rIdChart" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>'
    );
    zip.file(sheet1RelsPath, sheet1Rels);

    let contentTypes = await zip.file('[Content_Types].xml').async('string');
    contentTypes = contentTypes.replace(
      '</Types>',
      '<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>'
    );
    zip.file('[Content_Types].xml', contentTypes);

    const finalBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(finalBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Metricas_Muestra_BellaVista_${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ============================================================================
  // RENDERIZADO DEL PANEL DE GESTIÓN (EDITOR / ADMIN)
  // ============================================================================
  if (rolGestion) {
    const metricas = calcularMetricas();

    return (
      <div className="min-h-screen bg-stone-100 text-stone-900 pb-12">
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#14263d] text-sky-50 shadow-[0_8px_24px_rgba(20,38,61,0.2)]">
        <div className="mx-auto grid max-w-6xl grid-cols-2 items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] sm:gap-5 sm:px-6">
          <div className="brand-logo-shell flex h-14 w-full items-center justify-center px-2 py-1 sm:h-[4.5rem] sm:max-w-56 sm:justify-self-end">
            <img src="/logos/escudo-municipalidad.webp" alt="Municipalidad de Bella Vista" className="max-h-full max-w-full object-contain" />
          </div>
          <div className="brand-logo-shell flex h-14 w-full items-center justify-center px-2 py-1 sm:col-start-3 sm:row-start-1 sm:h-[4.5rem] sm:max-w-56">
            <img src="/logos/cetem-claro.webp" alt="CETEM · Centro de Educación Tecnológica Municipal" className="max-h-full max-w-full object-contain" />
          </div>
          <div className="col-span-2 text-center sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:min-w-64">
            <span className="block font-serif text-sm font-bold uppercase leading-tight tracking-[0.14em] sm:text-base">Memoria de Bella Vista</span>
            <span className="mt-1 block text-[10px] text-sky-200/85 sm:text-xs">{visitante ? `Visitante: ${visitante}` : 'Muestra histórica interactiva'}</span>
          </div>
          <div className="col-span-2 flex items-center justify-center gap-2 sm:col-span-1 sm:col-start-4 sm:row-start-1 sm:justify-self-end">
            {pantalla !== 'qr' && (
              <button onClick={volverAlInicio} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-300/30 bg-sky-300/15 px-3 py-2 text-xs font-semibold text-sky-100 transition hover:bg-sky-300/25" title="Volver al inicio del recorrido">
                <ChevronLeft className="h-4 w-4 text-sky-300" /><span className="hidden md:inline">Inicio</span>
              </button>
            )}
            {pantalla !== 'qr' && pantalla !== 'registro' && pantalla !== 'video' && (
              <button onClick={() => { setEscenaIntro(0); setPantalla('video'); }} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-300/30 bg-sky-300/15 px-3 py-2 text-xs font-semibold text-sky-100 transition hover:bg-sky-300/25" title="Volver a ver el video introductorio">
                <Play className="h-4 w-4 text-sky-300" /><span className="hidden md:inline">Introducción</span>
              </button>
            )}
            <button
              onClick={rolGestion ? cerrarSesionGestion : () => setMostrarLoginModal(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-sky-100 transition hover:bg-white/20"
              title={rolGestion ? 'Cerrar sesión' : 'Iniciar sesión'}
            >
              {rolGestion ? <LogOut className="h-4 w-4 text-sky-400" /> : <Shield className="h-4 w-4 text-sky-400" />}
              <span className="hidden sm:inline">
                {rolGestion ? (usuarioActual ? `${usuarioActual.usuario} · Cerrar sesión` : 'Cerrar sesión') : 'Iniciar sesión'}
              </span>
            </button>
          </div>
        </div>
      </header>
        <section className="mx-auto mt-7 max-w-5xl px-4 sm:px-6">
          <div className="overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#14263d] via-[#173a56] to-sky-800 p-6 text-white shadow-[0_18px_48px_rgba(20,38,61,0.2)] sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-sky-100">
                  <Shield className="h-3.5 w-3.5 text-sky-300" />
                  {rolGestion === 'admin'
                    ? 'Administrador · Acceso completo'
                    : rolGestion === 'encargado'
                      ? 'Encargado · Control de validaciones'
                      : 'Editor · Gestión de personajes'}
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {rolGestion === 'admin'
                    ? 'Panel de administración'
                    : rolGestion === 'encargado'
                      ? 'Control de validaciones'
                      : 'Panel de edición'}
                </h1>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-sky-100/80">
                  {rolGestion === 'admin'
                    ? 'Gestiona los perfiles, revisa la participación y configura la muestra histórica.'
                    : rolGestion === 'encargado'
                      ? 'Inicia y cierra las validaciones de cada ronda. Las respuestas quedan registradas para el administrador.'
                      : 'Actualiza los perfiles históricos y mantén al día el contenido de la muestra.'}
                </p>
              </div>
              {rolGestion === 'admin' && (
                <div className="grid grid-cols-3 gap-2 sm:min-w-[360px]">
                  {[
                    { label: 'Personajes activos', value: personajes.filter((p) => p.activo).length },
                    { label: 'Aportes', value: interacciones.length },
                    { label: 'Votaciones', value: rankings.length }
                  ].map((item) => (
                    <div key={item.label} className="rounded-2xl border border-white/10 bg-white/10 px-3 py-3 text-center backdrop-blur-sm">
                      <span className="block text-xl font-extrabold sm:text-2xl">{item.value}</span>
                      <span className="mt-1 block text-[10px] leading-tight text-sky-100/80 sm:text-xs">{item.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Navegación de Pestañas según Rol */}
        <div className="max-w-5xl mx-auto px-4 mt-6">
          <div className="flex flex-wrap gap-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-sm">
            {rolGestion !== 'encargado' && (
              <>
                <button
                  onClick={() => setTabAdmin('historicos')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    tabAdmin === 'historicos'
                      ? 'bg-sky-800 text-white shadow'
                      : 'bg-white text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  Personajes históricos ({personajes.length})
                </button>

                <button
                  onClick={() => setTabAdmin('actuales')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    tabAdmin === 'actuales'
                      ? 'bg-sky-800 text-white shadow'
                      : 'bg-white text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  Personajes Actuales ({personajesActuales.length})
                </button>
              </>
            )}

            {(rolGestion === 'encargado' || rolGestion === 'admin') && (
              <button
                onClick={() => setTabAdmin('eventos')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                  tabAdmin === 'eventos'
                    ? 'bg-sky-800 text-white shadow'
                    : 'bg-white text-stone-700 hover:bg-stone-200'
                }`}
              >
                Validaciones ({participacionActiva ? 'Activas' : 'Cerradas'})
              </button>
            )}

            {rolGestion === 'admin' && (
              <>
                <button
                  onClick={() => setTabAdmin('historial')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    tabAdmin === 'historial'
                      ? 'bg-sky-800 text-white shadow'
                      : 'bg-white text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  Historial ({historialEventos.length})
                </button>
                <button
                  onClick={() => setTabAdmin('metricas')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    tabAdmin === 'metricas'
                      ? 'bg-sky-800 text-white shadow'
                      : 'bg-white text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  Resultados y Excel ({rankings.length} votos)
                </button>
                <button
                  onClick={() => setTabAdmin('comentarios')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    tabAdmin === 'comentarios'
                      ? 'bg-sky-800 text-white shadow'
                      : 'bg-white text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  Moderar Comentarios ({interacciones.length})
                </button>
                <button
                  onClick={() => setTabAdmin('config')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    tabAdmin === 'config'
                      ? 'bg-sky-800 text-white shadow'
                      : 'bg-white text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  Video Introductorio
                </button>
                <button
                  onClick={() => { setTabAdmin('usuarios'); setMensajeUsuarios(''); }}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    tabAdmin === 'usuarios'
                      ? 'bg-sky-800 text-white shadow'
                      : 'bg-white text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  Usuarios ({usuarios.length})
                </button>
              </>
            )}
          </div>

          {/* PESTAÑA 1: GESTIÓN DE PERSONAJES (ADMIN Y EDITOR) */}
          {tabAdmin === 'historicos' && (
            <div className="mt-6">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-xl font-bold text-stone-900">
                  Personajes históricos
                </h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => iniciarNuevoPersonaje('historico')}
                    className="flex items-center gap-2 rounded-xl bg-sky-800 px-4 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-sky-900"
                  >
                    <Plus className="h-4 w-4" /> Nuevo personaje histórico
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {personajes
                  .sort((a, b) => a.orden - b.orden)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-row gap-4 rounded-[22px] border border-sky-900/10 bg-white p-4 text-left shadow-[0_8px_24px_rgba(68,55,38,0.08)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_14px_32px_rgba(20,38,61,0.14)] group"
                    >
                      <img
                        src={p.foto || getAvatarFallback(p.nombre)}
                        onError={(e) => {
                          e.currentTarget.src = getAvatarFallback(p.nombre);
                        }}
                        alt={p.nombre}
                        className="h-28 w-24 shrink-0 rounded-xl border border-sky-900/10 bg-sky-50 object-cover"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {!p.activo && (
                            <span className="text-xs font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded">
                              Oculto
                            </span>
                          )}
                        </div>
                        <h3 className="font-bold text-stone-900 mt-1 truncate">{p.nombre}</h3>
                        <p className="text-xs text-sky-800 font-medium">{p.eje}</p>
                        <p className="text-xs text-stone-600 line-clamp-2 mt-1">{p.resena}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <button onClick={() => editarPersonaje(p, 'historico')} className="flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-200">
                            <Edit3 className="h-3.5 w-3.5" /> Editar
                          </button>
                          <button onClick={() => toggleActivoPersonaje(p.id, 'historico')} className="flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-900 hover:bg-sky-100">
                            {p.activo ? <><EyeOff className="h-3.5 w-3.5" /> Ocultar</> : <><Eye className="h-3.5 w-3.5" /> Mostrar</>}
                          </button>
                          <button onClick={() => eliminarPersonaje(p.id, 'historico')} className="flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100">
                            <Trash2 className="h-3.5 w-3.5" /> Eliminar
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* MÓDULO: PERSONAJES ACTUALES */}
          {tabAdmin === 'actuales' && (
            <div className="mt-6">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-xl font-bold text-stone-900">Personajes actuales</h2>
                  <p className="mt-1 text-sm text-stone-600">Gestiona referentes y protagonistas del presente.</p>
                </div>
                <button
                  onClick={() => iniciarNuevoPersonaje('actual')}
                  className="flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-emerald-800"
                >
                  <Plus className="h-4 w-4" /> Nuevo personaje actual
                </button>
              </div>

              {personajesActuales.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-emerald-900/20 bg-white p-8 text-center text-sm text-stone-600">
                  Todavía no hay personajes actuales. Crea el primero desde este módulo.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {[...personajesActuales].sort((a, b) => a.orden - b.orden).map((p) => (
                    <div key={p.id} className="flex flex-row gap-4 rounded-[22px] border border-emerald-900/10 bg-white p-4 text-left shadow-[0_8px_24px_rgba(68,55,38,0.08)]">
                      <img
                        src={p.foto || getAvatarFallback(p.nombre)}
                        onError={(e) => { e.currentTarget.src = getAvatarFallback(p.nombre); }}
                        alt={p.nombre}
                        className="h-28 w-24 shrink-0 rounded-xl border border-emerald-900/10 bg-emerald-50 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        {!p.activo && <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">Oculto</span>}
                        <h3 className="mt-1 truncate font-bold text-stone-900">{p.nombre}</h3>
                        <p className="text-xs font-medium text-emerald-800">{p.eje}</p>
                        {p.periodo && <p className="mt-1 text-xs text-stone-500">{p.periodo}</p>}
                        <p className="mt-1 line-clamp-2 text-xs text-stone-600">{p.resena}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <button onClick={() => editarPersonaje(p, 'actual')} className="flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-200">
                            <Edit3 className="h-3.5 w-3.5" /> Editar
                          </button>
                          <button onClick={() => toggleActivoPersonaje(p.id, 'actual')} className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100">
                            {p.activo ? <><EyeOff className="h-3.5 w-3.5" /> Ocultar</> : <><Eye className="h-3.5 w-3.5" /> Mostrar</>}
                          </button>
                          <button onClick={() => eliminarPersonaje(p.id, 'actual')} className="flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100">
                            <Trash2 className="h-3.5 w-3.5" /> Eliminar
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PESTAÑA: EVENTOS Y VALIDACIONES (ADMINISTRADOR Y ENCARGADO) */}
          {tabAdmin === 'eventos' && (rolGestion === 'encargado' || rolGestion === 'admin') && (
            <div className="mt-6 space-y-5">
              <div>
                <h2 className="text-xl font-bold text-stone-900">Eventos y validaciones</h2>
                <p className="mt-1 text-sm text-stone-600">
                  Inicia o cierra la ronda de participación de los visitantes.
                </p>
              </div>

              <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-stretch">
                <div className={`rounded-2xl border p-5 shadow-sm ${participacionActiva ? 'border-emerald-200 bg-emerald-50' : 'border-stone-200 bg-white'}`}>
                  <div class="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full ${participacionActiva ? 'bg-emerald-500' : 'bg-stone-400'}`} />
                        <span className={`text-sm font-bold ${participacionActiva ? 'text-emerald-800' : 'text-stone-600'}`}>
                          {participacionActiva ? 'Evento activo' : 'Sin evento activo'}
                        </span>
                      </div>
                      {eventoActivo ? (
                        <>
                          <h3 className="mt-3 text-lg font-extrabold text-stone-900">{eventoActivo.nombre}</h3>
                          <p className="mt-1 text-xs text-stone-500">
                            Iniciado por {eventoActivo.responsable} · {new Date(eventoActivo.inicio).toLocaleString('es-AR')}
                          </p>
                        </>
                      ) : (
                        <p class="mt-3 text-sm text-stone-600">Las valoraciones están cerradas hasta que se inicie un evento.</p>
                      )}
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${participacionActiva ? 'bg-emerald-700 text-white' : 'bg-stone-100 text-stone-600'}`}>
                      {participacionActiva ? 'Aceptando respuestas' : 'Cerrado'}
                    </span>
                  </div>

                  {participacionActiva && (
                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-emerald-200 bg-white/80 px-4 py-3">
                        <span className="block text-2xl font-extrabold text-emerald-900">{interacciones.length}</span>
                        <span className="text-xs font-medium text-stone-600">Aportes registrados</span>
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-white/80 px-4 py-3">
                        <span className="block text-2xl font-extrabold text-emerald-900">{rankings.length}</span>
                        <span className="text-xs font-medium text-stone-600">Rankings registrados</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col justify-center gap-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:w-72">
                  <button
                    type="button"
                    onClick={iniciarNuevaRonda}
                    disabled={participacionActiva}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-500"
                  >
                    <Play className="h-4 w-4" /> Iniciar evento
                  </button>
                  <button
                    type="button"
                    onClick={cerrarRonda}
                    disabled={!participacionActiva}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
                  >
                    <Square className="h-4 w-4" /> Cerrar evento
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PESTAÑA: ADMINISTRACIÓN DE USUARIOS (SOLO ADMIN) */}
          {tabAdmin === 'usuarios' && rolGestion === 'admin' && (
            <div className="mt-6 space-y-5">
              <div>
                <h2 className="text-xl font-bold text-stone-900">Usuarios y permisos</h2>
                <p className="mt-1 text-sm text-stone-600">Crea cuentas y asigna qué áreas puede administrar cada persona.</p>
              </div>

              <form onSubmit={crearUsuario} className="grid gap-3 rounded-2xl border border-sky-900/10 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-[1.1fr_1.1fr_0.8fr_auto] lg:items-end">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-stone-700">Nombre de usuario</label>
                  <input required value={nuevoUsuarioNombre} onChange={(e) => setNuevoUsuarioNombre(e.target.value)} autoComplete="off" className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-100" placeholder="Ej.: maria" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-stone-700">Contraseña (mínimo 6 caracteres)</label>
                  <input required type="password" minLength={6} value={nuevoUsuarioClave} onChange={(e) => setNuevoUsuarioClave(e.target.value)} autoComplete="new-password" className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-100" placeholder="Crear contraseña" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-stone-700">Rol inicial</label>
                  <select value={nuevoUsuarioRol} onChange={(e) => setNuevoUsuarioRol(e.target.value)} className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm focus:border-sky-700 focus:outline-none">
                    <option value="editor">Editor</option>
                    <option value="encargado">Encargado de validaciones</option>
                    <option value="admin">Administrador</option>
                  </select>
                </div>
                <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-900">
                  <Plus className="h-4 w-4" /> Crear usuario
                </button>
              </form>

              {mensajeUsuarios && <p role="status" className="rounded-xl bg-sky-50 px-4 py-3 text-sm font-medium text-sky-900">{mensajeUsuarios}</p>}

              <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
                <div className="border-b border-stone-200 px-5 py-4">
                  <h3 className="font-semibold text-stone-900">Cuentas registradas <span className="ml-1 text-sm font-normal text-stone-500">({usuarios.length})</span></h3>
                </div>
                <ul className="divide-y divide-stone-100">
                  {usuarios.map((usuario) => (
                    <li key={usuario.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-bold uppercase text-sky-900">{usuario.usuario.slice(0, 1)}</span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-stone-900">{usuario.usuario}{usuario.id === usuarioActualId && <span className="ml-2 text-xs font-medium text-sky-700">Tu cuenta</span>}</p>
                          <p className="text-xs text-stone-500">
                            {usuario.rol === 'admin'
                              ? 'Acceso completo a la gestión'
                              : usuario.rol === 'encargado'
                                ? 'Inicia y cierra las validaciones'
                                : 'Puede administrar personajes'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 sm:pl-4">
                        <label className="sr-only" htmlFor={`rol-${usuario.id}`}>Rol de {usuario.usuario}</label>
                        <select id={`rol-${usuario.id}`} value={usuario.rol} disabled={usuario.id === usuarioActualId} onChange={(e) => cambiarRolUsuario(usuario.id, e.target.value)} className="min-w-36 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm disabled:bg-stone-100 disabled:text-stone-500">
                          <option value="editor">Editor</option>
                          <option value="encargado">Encargado de validaciones</option>
                          <option value="admin">Administrador</option>
                        </select>
                        <button type="button" onClick={() => eliminarUsuario(usuario.id)} disabled={usuario.id === usuarioActualId} className="rounded-xl p-2 text-stone-500 transition hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-30" title={`Eliminar usuario ${usuario.usuario}`}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => alternarBloqueoUsuario(usuario.id)} disabled={usuario.id === usuarioActualId} className={`rounded-xl p-2 transition ${usuario.bloqueado ? 'text-red-600 hover:bg-red-50' : 'text-sky-600 hover:bg-sky-50'}`} title={usuario.bloqueado ? `Desbloquear usuario ${usuario.usuario}` : `Bloquear usuario ${usuario.usuario}`}>
                          {usuario.bloqueado ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="text-xs leading-relaxed text-stone-500">Estas cuentas se guardan en este navegador. Para compartir usuarios entre dispositivos o protegerlos en producción, la aplicación necesita autenticación y almacenamiento en un servidor.</p>
            </div>
          )}

          {/* PESTAÑA 3: MÉTRICAS Y EXPORTACIÓN EXCEL (SOLO ADMIN) */}
          {tabAdmin === 'historial' && rolGestion === 'admin' && (() => {
            const eventoSeleccionado = historialEventos.find((evento) => evento.id === reporteEventoId);
            const reporteSeleccionado = calcularReporteEvento(eventoSeleccionado);
            return (
              <div className="mt-6 space-y-5">
                <div><h2 className="text-xl font-bold text-stone-900">Historial y reportes por evento</h2><p className="mt-1 text-sm text-stone-600">Selecciona una ronda cerrada para consultar sus resultados.</p></div>
                {historialEventos.length === 0 ? <div className="rounded-2xl border bg-white p-8 text-center text-stone-600">Todavía no hay eventos cerrados.</div> : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{historialEventos.map((evento) => <button key={evento.id} onClick={() => setReporteEventoId(evento.id)} className={`rounded-2xl border p-4 text-left shadow-sm transition hover:shadow-md ${evento.id === reporteEventoId ? 'border-sky-700 bg-sky-50 ring-2 ring-sky-700/15' : 'border-stone-200 bg-white'}`}><span className="text-[10px] font-bold uppercase text-sky-800">Evento cerrado</span><h3 className="mt-1 font-bold text-stone-900">{evento.nombre}</h3><p className="mt-1 text-xs text-stone-500">{new Date(evento.inicio).toLocaleString('es-AR')} · por {evento.responsable}</p><p className="mt-3 text-xs font-semibold text-stone-600">{evento.interacciones?.length || 0} valoraciones · {evento.rankings?.length || 0} rankings</p><span className="mt-3 inline-flex rounded-lg bg-sky-800 px-3 py-1.5 text-xs font-bold text-white">Ver reporte</span></button>)}</div>
                )}
                {eventoSeleccionado && <button onClick={imprimirReporteEvento} className="no-print inline-flex items-center gap-2 rounded-xl bg-sky-800 px-4 py-3 text-sm font-bold text-white shadow transition hover:bg-sky-900"><Download className="h-4 w-4" />Exportar reporte en PDF</button>}
                {eventoSeleccionado && <div id="reporte-evento-imprimible" className="space-y-5">
                  <div className="flex flex-col gap-3 rounded-2xl bg-[#173a56] p-5 text-white sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-sky-200">Reporte del evento</p><h3 className="mt-1 text-xl font-extrabold">{eventoSeleccionado.nombre}</h3><p className="mt-1 text-xs text-sky-100/80">{new Date(eventoSeleccionado.inicio).toLocaleString('es-AR')} — {eventoSeleccionado.cierre ? new Date(eventoSeleccionado.cierre).toLocaleString('es-AR') : 'sin cierre'}</p></div><button onClick={() => exportarReporteEvento(eventoSeleccionado)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-600"><Download className="h-4 w-4" />Exportar Excel con gráficos</button></div>
                  <div className="grid gap-4 lg:grid-cols-2">{[['actual', 'Ranking promedio · Personajes actuales'], ['historico', 'Ranking promedio · Personajes históricos']].map(([tipo, titulo]) => {
                    const ordenPromedio = reporteSeleccionado.filter((p) => p.tipo === tipo && p.promedioRanking !== null).sort((a, b) => a.promedioRanking - b.promedioRanking);
                    return <section key={tipo} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"><h3 className="mb-3 font-bold text-stone-900">{titulo}</h3>{ordenPromedio.length ? <ol className="space-y-2">{ordenPromedio.map((p, index) => <li key={p.id} className="flex items-center gap-3 rounded-xl bg-[#f1f6f8] p-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-800 text-sm font-extrabold text-white">{index + 1}</span><span className="min-w-0 flex-1 text-sm font-semibold text-stone-800">{p.nombre}</span><span className="text-xs font-bold text-sky-900">Puesto promedio {p.promedioRanking.toFixed(2)}</span></li>)}</ol> : <p className="text-sm text-stone-500">Aún no hay rankings de este módulo.</p>}</section>;
                  })}</div>
                  {['historico', 'actual'].map((tipo) => <section key={tipo} className="space-y-3"><h3 className="text-lg font-extrabold text-stone-900">{tipo === 'actual' ? 'Personajes actuales' : 'Personajes históricos'}</h3>{reporteSeleccionado.filter((p) => p.tipo === tipo).map((p) => <article key={p.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"><h4 className="border-b border-stone-200 bg-white px-4 py-3 text-base font-extrabold text-[#173a56]">{p.nombre}</h4><div className="grid gap-3 bg-[#f1f6f8] p-4 sm:grid-cols-3"><div><p className="text-[10px] font-bold uppercase text-stone-500">Valoración promedio</p><p className="text-lg font-extrabold text-sky-900">{p.promedioEstrellas === null ? 'Sin valoraciones' : `${p.promedioEstrellas.toFixed(2)} / 5`}</p><p className="text-xs text-stone-500">{p.cantidadValoraciones} valoraciones</p></div><div><p className="text-[10px] font-bold uppercase text-stone-500">Promedio de ranking</p><p className="text-lg font-extrabold text-sky-900">{p.promedioRanking === null ? 'Sin rankings' : `Puesto #${p.promedioRanking.toFixed(2)}`}</p><p className="text-xs text-stone-500">{p.cantidadRankings} rankings</p></div><div><p className="text-[10px] font-bold uppercase text-stone-500">Palabra más votada</p><p className="text-lg font-extrabold text-sky-900">{p.palabrasOrdenadas[0]?.[1] ? p.palabrasOrdenadas[0][0] : 'Sin votos'}</p><p className="text-xs text-stone-500">{p.palabrasOrdenadas[0]?.[1] || 0} selecciones</p></div></div>
                    <div className="grid gap-4 p-4 lg:grid-cols-2"><div><h4 className="mb-2 text-sm font-bold text-stone-800">Todas las palabras obtenidas</h4><div className="flex flex-wrap gap-2">{p.palabrasOrdenadas.map(([palabra, votos]) => <span key={palabra} className={`rounded-full border px-3 py-1 text-xs font-semibold ${votos > 0 ? 'border-sky-200 bg-sky-50 text-sky-900' : 'border-stone-200 bg-stone-50 text-stone-500'}`}>{palabra} · {votos}</span>)}</div></div><div><h4 className="mb-2 text-sm font-bold text-stone-800">Comentarios ({p.comentarios.length})</h4><div className="max-h-64 space-y-2 overflow-y-auto">{p.comentarios.length ? p.comentarios.map((item) => <div key={item.id} className={`rounded-xl border p-3 text-sm ${p.comentarioDestacado?.id === item.id ? 'border-amber-300 bg-amber-50' : 'border-stone-100 bg-stone-50'}`}><p className="font-semibold text-stone-800">{item.visitante || 'Visitante anónimo'}{p.comentarioDestacado?.id === item.id && <span className="ml-2 text-[10px] font-bold uppercase text-amber-800">Destacado</span>}</p><p className="mt-1 whitespace-pre-wrap text-stone-700">{item.comentario || 'Sin comentario escrito'}</p><p className="mt-1 text-[10px] text-stone-400">{item.fecha}</p></div>) : <p className="text-xs text-stone-500">No se recibieron comentarios.</p>}</div><p className="mt-2 text-[10px] text-stone-400">Comentario destacado: escrito más desarrollado, según cantidad de palabras.</p></div></div></article>)}</section>)}
                </div>}
              </div>
            );
          })()}

          {tabAdmin === 'metricas' && rolGestion === 'admin' && (
            <div className="mt-6 space-y-6">
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-stone-900">
                    Resultados de Relevancia e Interacciones
                  </h2>
                  <p className="text-sm text-stone-600">
                    {rankings.length} recorridos finalizados • {interacciones.length} comentarios registrados
                  </p>
                </div>
                <button
                  onClick={exportarExcelConGrafico}
                  className="flex items-center justify-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-3 rounded-xl font-semibold shadow transition"
                >
                  <Download className="w-5 h-5" />
                  Exportar Excel con Gráfico (.xlsx)
                </button>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-stone-800 text-sky-50 text-xs uppercase">
                        <th className="py-3 px-4">Puesto</th>
                        <th className="py-3 px-4">Personaje</th>
                        <th className="py-3 px-4 text-center">Puntaje Ranking</th>
                        <th className="py-3 px-4 text-center">Votos #1</th>
                        <th className="py-3 px-4 text-center">Estrellas</th>
                        <th className="py-3 px-4">Palabras más señaladas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 text-sm">
                      {metricas.map((m, i) => {
                        const topPalabras = Object.entries(m.conteoPalabras)
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 3);
                        return (
                          <tr key={m.id} className="hover:bg-stone-50">
                            <td className="py-3 px-4 font-bold text-sky-900">#{i + 1}</td>
                            <td className="py-3 px-4 font-semibold text-stone-900">{m.nombre}</td>
                            <td className="py-3 px-4 text-center font-bold">{m.puntosRanking} pts</td>
                            <td className="py-3 px-4 text-center">{m.mencionesTop1}</td>
                            <td className="py-3 px-4 text-center">
                              ★ {m.promedioEstrellas} ({m.cantidadComentarios})
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap gap-1">
                                {topPalabras.length > 0 ? (
                                  topPalabras.map(([pal, cant]) => (
                                    <span
                                      key={pal}
                                      className="text-xs bg-sky-100 text-sky-900 px-2 py-0.5 rounded-full font-medium"
                                    >
                                      {pal} ({cant})
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-xs text-stone-400">Sin marcas aún</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PESTAÑA 3: MODERACIÓN DE COMENTARIOS (SOLO ADMIN) */}
          {tabAdmin === 'comentarios' && rolGestion === 'admin' && (
            <div className="mt-6 space-y-3">
              <h2 className="text-xl font-bold text-stone-800">Comentarios de los Visitantes</h2>
              {interacciones.length === 0 ? (
                <div className="bg-white p-8 rounded-2xl text-center text-stone-500 border border-stone-200">
                  Aún no hay comentarios registrados en la muestra.
                </div>
              ) : (
                interacciones.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white p-4 rounded-2xl shadow-sm border border-stone-200 flex justify-between items-start gap-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-stone-900">{item.visitante}</span>
                        <span className="text-xs text-stone-500">sobre</span>
                        <span className="text-xs font-semibold bg-sky-100 text-sky-900 px-2 py-0.5 rounded">
                          {item.personajeNombre}
                        </span>
                        <span className="text-xs text-sky-600 font-bold">
                          {'★'.repeat(item.estrellas)}
                        </span>
                      </div>
                      {item.palabras?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {item.palabras.map((w) => (
                            <span
                              key={w}
                              className="text-[11px] bg-stone-100 text-stone-700 px-2 py-0.5 rounded-full border border-stone-300"
                            >
                              #{w}
                            </span>
                          ))}
                        </div>
                      )}
                      {item.comentario && (
                        <p className="text-sm text-stone-700 mt-2">{item.comentario}</p>
                      )}
                      <span className="text-[11px] text-stone-400 block mt-1">{item.fecha}</span>
                    </div>
                    <button
                      onClick={() => eliminarComentario(item.id)}
                      className="text-red-600 hover:bg-red-50 p-2 rounded-lg transition"
                      title="Eliminar comentario"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* PESTAÑA 4: CONFIGURACIÓN VIDEO (SOLO ADMIN) */}
          {tabAdmin === 'config' && rolGestion === 'admin' && (
            <div className="mt-6 bg-white p-6 rounded-2xl shadow-sm border border-stone-200 max-w-2xl">
              <h2 className="text-xl font-bold text-stone-900 mb-2 flex items-center gap-2">
                <Video className="w-5 h-5 text-sky-800" />
                Video Introductorio de la Muestra
              </h2>
              <p className="text-sm text-stone-600 mb-4">
                Ingresa la URL directa de un archivo `.mp4` que se reproducirá inmediatamente después de que el visitante registre su nombre.
              </p>
              <input
                type="text"
                value={videoUrl}
                               onChange={(e) => setVideoUrl(e.target.value)}
                className="w-full border border-stone-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-700"
                placeholder="https://..."
              />
            </div>
          )}
        </div>

        {/* MODAL DE EDICIÓN / CREACIÓN DE PERSONAJE */}
        {editandoPersonaje && (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={guardarPersonaje}

              className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl my-8"
            >
              <h3 className="text-lg font-bold text-stone-900">
                {editandoPersonaje.esNuevo
                  ? (editandoPersonaje.tipo === 'actual' ? 'Agregar personaje actual' : 'Agregar personaje histórico')
                  : (editandoPersonaje.tipo === 'actual' ? 'Editar personaje actual' : 'Editar personaje histórico')}
              </h3>

              <div className="flex items-center gap-4">
                <img
                  src={editandoPersonaje.foto || getAvatarFallback(editandoPersonaje.nombre || 'BV')}
                  onError={(e) => {
                    e.currentTarget.src = getAvatarFallback(editandoPersonaje.nombre || 'BV');
                  }}
                  alt="Vista previa"
                  className="w-20 h-24 object-cover rounded-xl border border-stone-300 bg-stone-100"
                />
                <div className="flex-1 space-y-2">
                  <label className="inline-flex items-center gap-2 bg-sky-800 hover:bg-sky-900 text-white text-xs font-semibold px-3 py-2 rounded-lg cursor-pointer">
                    <Upload className="w-4 h-4" />
                    Subir Fotografía / Ilustración
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleSubirImagen}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={editandoPersonaje.foto}
                    onChange={(e) =>
                      setEditandoPersonaje({ ...editandoPersonaje, foto: e.target.value })
                    }
                    placeholder="O pega una URL de imagen (/personajes/1.jpg)"
                    className="w-full border border-stone-300 rounded-lg px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Orden</label>
                  <input
                    type="number"
                    value={editandoPersonaje.orden}
                    onChange={(e) =>
                      setEditandoPersonaje({
                        ...editandoPersonaje,
                        orden: parseInt(e.target.value, 10) || 1
                      })
                    }
                    className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Nombre completo
                  </label>
                  <input
                    type="text"
                    required
                    value={editandoPersonaje.nombre}
                    onChange={(e) =>
                      setEditandoPersonaje({ ...editandoPersonaje, nombre: e.target.value })
                    }
                    className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm"
                    placeholder="Nombre o apodo"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Eje temático o área
                </label>
                <input
                  type="text"
                  value={editandoPersonaje.eje}
                  onChange={(e) =>
                    setEditandoPersonaje({ ...editandoPersonaje, eje: e.target.value })
                  }
                  className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              {editandoPersonaje.tipo !== 'actual' && (
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Reseña histórica (texto y lectura en voz alta)
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={editandoPersonaje.resena || ''}
                    onChange={(e) =>
                      setEditandoPersonaje({ ...editandoPersonaje, resena: e.target.value })
                    }
                    className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              )}

              {editandoPersonaje.tipo !== 'actual' && (
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Su legado</label>
                  <textarea
                    rows={2}
                    value={editandoPersonaje.legado || ''}
                    onChange={(e) =>
                      setEditandoPersonaje({ ...editandoPersonaje, legado: e.target.value })
                    }
                    className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Palabras relacionadas seleccionables
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {editandoPersonaje.palabras.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 text-xs bg-sky-100 text-sky-900 px-2.5 py-1 rounded-full font-medium"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() =>
                          setEditandoPersonaje({
                            ...editandoPersonaje,
                            palabras: editandoPersonaje.palabras.filter((t) => t !== tag)
                          })
                        }
                        className="text-sky-700 hover:text-red-700 font-bold"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nuevoTagInput}
                    onChange={(e) => setNuevoTagInput(e.target.value)}
                    placeholder="Nueva palabra clave..."
                    className="flex-1 border border-stone-300 rounded-xl px-3 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!nuevoTagInput.trim()) return;
                      if (!editandoPersonaje.palabras.includes(nuevoTagInput.trim())) {
                        setEditandoPersonaje({
                          ...editandoPersonaje,
                          palabras: [...editandoPersonaje.palabras, nuevoTagInput.trim()]
                        });
                      }
                      setNuevoTagInput('');
                    }}
                    className="bg-stone-800 text-white px-3 py-1.5 rounded-xl text-xs font-semibold"
                  >
                    Añadir
                  </button>
                </div>
              </div>

              {editandoPersonaje.tipo === 'actual' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">Período de desempeño</label>
                  <input
                    type="text"
                    value={editandoPersonaje.periodo || ''}
                    onChange={(e) => setEditandoPersonaje({ ...editandoPersonaje, periodo: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    placeholder="Ej.: 2023–presente"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditandoPersonaje(null)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-100"
                >
                  Cancelar
                </button>
                <button

                  type="submit"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        )}

        {mostrarAvisoValoracion && (
          <div className="fixed inset-x-0 top-20 z-[60] px-4 flex justify-center pointer-events-none">
            <div className="bg-emerald-700 text-white rounded-2xl shadow-2xl px-5 py-4 flex items-center gap-3 border-2 border-emerald-300 max-w-sm w-full animate-pulse">
              <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="font-extrabold text-base">¡Valoración registrada!</p>
                <p className="text-xs text-emerald-100">Tu aporte quedó guardado.</p>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // FLUJO DEL VISITANTE (MOBILE-FIRST)

  // ============================================================================
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#ffffff_0%,#f4f8fb_48%,#e8f0f5_100%)] text-stone-900 font-sans selection:bg-sky-200">
      {/* BARRA SUPERIOR */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#14263d] text-sky-50 shadow-[0_8px_24px_rgba(20,38,61,0.2)]">
        <div className="mx-auto grid max-w-6xl grid-cols-2 items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] sm:gap-5 sm:px-6">
          <div className="brand-logo-shell flex h-14 w-full items-center justify-center px-2 py-1 sm:h-[4.5rem] sm:max-w-56 sm:justify-self-end">
            <img src="/logos/escudo-municipalidad.webp" alt="Municipalidad de Bella Vista" className="max-h-full max-w-full object-contain" />
          </div>
          <div className="brand-logo-shell flex h-14 w-full items-center justify-center px-2 py-1 sm:col-start-3 sm:row-start-1 sm:h-[4.5rem] sm:max-w-56">
            <img src="/logos/cetem-claro.webp" alt="CETEM · Centro de Educación Tecnológica Municipal" className="max-h-full max-w-full object-contain" />
          </div>
          <div className="col-span-2 text-center sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:min-w-64">
            <span className="block font-serif text-sm font-bold uppercase leading-tight tracking-[0.14em] sm:text-base">Memoria de Bella Vista</span>
            <span className="mt-1 block text-[10px] text-sky-200/85 sm:text-xs">{visitante ? `Visitante: ${visitante}` : 'Muestra histórica interactiva'}</span>
          </div>
          <div className="col-span-2 flex items-center justify-center gap-2 sm:col-span-1 sm:col-start-4 sm:row-start-1 sm:justify-self-end">
            {pantalla !== 'qr' && (
              <button onClick={volverAlInicio} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-300/30 bg-sky-300/15 px-3 py-2 text-xs font-semibold text-sky-100 transition hover:bg-sky-300/25" title="Volver al inicio del recorrido">
                <ChevronLeft className="h-4 w-4 text-sky-300" /><span className="hidden md:inline">Inicio</span>
              </button>
            )}
            {pantalla !== 'qr' && pantalla !== 'registro' && pantalla !== 'video' && (
              <button onClick={() => { setEscenaIntro(0); setPantalla('video'); }} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-300/30 bg-sky-300/15 px-3 py-2 text-xs font-semibold text-sky-100 transition hover:bg-sky-300/25" title="Volver a ver el video introductorio">
                <Play className="h-4 w-4 text-sky-300" /><span className="hidden md:inline">Introducción</span>
              </button>
            )}
            <button
              onClick={rolGestion ? cerrarSesionGestion : () => setMostrarLoginModal(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-sky-100 transition hover:bg-white/20"
              title={rolGestion ? 'Cerrar sesión' : 'Iniciar sesión'}
            >
              {rolGestion ? <LogOut className="h-4 w-4 text-sky-400" /> : <Shield className="h-4 w-4 text-sky-400" />}
              <span className="hidden sm:inline">
                {rolGestion ? (usuarioActual ? `${usuarioActual.usuario} · Cerrar sesión` : 'Cerrar sesión') : 'Iniciar sesión'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {['qr','registro','video','galeria','galeriaActual','detalle','ranking','gracias'].includes(pantalla) && pantalla !== 'registro' && pantalla !== 'detalle' && pantalla !== 'ranking' && pantalla !== 'gracias' && (
          <nav aria-label="Módulos de la muestra" className="mb-5 flex flex-wrap justify-center gap-2">
            <button onClick={volverAlInicio} className={`rounded-full px-3 py-2 text-xs font-bold transition ${pantalla === 'qr' ? 'bg-[#173a56] text-white' : 'border border-stone-200 bg-white text-stone-700'}`}>Inicio</button>
            <button onClick={() => setPantalla('video')} className={`rounded-full px-3 py-2 text-xs font-bold transition ${pantalla === 'video' ? 'bg-[#173a56] text-white' : 'border border-stone-200 bg-white text-stone-700'}`}>Introducción</button>
            <button onClick={() => ingresarModulo('historico')} className={`rounded-full px-3 py-2 text-xs font-bold transition ${pantalla === 'galeria' ? 'bg-sky-800 text-white' : 'border border-stone-200 bg-white text-stone-700'}`}>Personajes históricos</button>
            <button onClick={() => ingresarModulo('actual')} className={`rounded-full px-3 py-2 text-xs font-bold transition ${pantalla === 'galeriaActual' ? 'bg-emerald-700 text-white' : 'border border-stone-200 bg-white text-stone-700'}`}>Personajes actuales</button>
          </nav>
        )}

        {/* PASO 0: PANTALLA CON CÓDIGO QR PREVIO AL REGISTRO */}
        {pantalla === 'qr' && (
          <div className="overflow-hidden rounded-[28px] border border-sky-900/10 bg-white shadow-[0_16px_40px_rgba(68,55,38,0.10)]">
            <div className="grid min-h-[520px] md:grid-cols-[1fr_0.72fr]">
              <div className="flex flex-col justify-center px-6 py-10 text-left md:px-10">
                <span className="mb-4 w-fit rounded-full border border-sky-700/15 bg-sky-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-sky-800">
                  Muestra histórica interactiva
                </span>
                <h1 className="font-serif text-4xl font-bold leading-tight text-[#173a56] sm:text-5xl">
                  Protagonistas de Bella Vista
                </h1>
                <p className="mt-4 max-w-lg text-sm leading-relajadas text-stone-600 sm:text-base">
                  Escanea el código QR de la sala para iniciar un recorrido por las personas que ayudaron a construir nuestra historia.
                </p>
                <button
                  onClick={() => setPantalla('registro')}
                  className="mt-7 w-full rounded-2xl bg-[#173a56] px-5 py-4 font-bold text-sky-50 shadow-lg transition hover:bg-[#1d4b70] md:w-fit md:min-w-64"
                >
                  Comenzar recorrido
                </button>
              </div>

              <button
                onClick={() => setPantalla('registro')}
                className="group flex min-h-64 items-center justify-center border-t border-sky-900/10 bg-[#edf4f7] p-8 transition hover:bg-[#e5eff3] md:border-l md:border-t-0"
                title="Iniciar recorrido"
              >
                <div className="rounded-[32px] border-2 border-dashed border-sky-800/30 bg-white p-5 shadow-inner transition group-hover:scale-[1.02]">
                  {!qrInicioNoDisponible ? (
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=12&data=${encodeURIComponent(URL_PUBLICA_APP)}`}
                      onError={() => setQrInicioNoDisponible(true)}
                      alt="Código QR para acceder a la muestra"
                      className="h-52 w-52 rounded-2xl bg-white sm:h-60 sm:w-60"
                    />
                  ) : (
                    <div role="status" className="flex h-52 w-52 items-center justify-center rounded-2xl bg-stone-50 px-5 text-center text-xs font-semibold text-stone-500 sm:h-60 sm:w-60">
                      El QR no está disponible ahora. Usa “Comenzar recorrido” en este dispositivo.
                    </div>
                  )}
                  <span className="mt-3 block text-xs font-bold uppercase tracking-wider text-sky-900">
                    Escanea para ingresar
                  </span>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* PASO 1: REGISTRO CON NOMBRE O APODO */}
        {pantalla === 'registro' && (
          <div className="bg-white rounded-3xl p-6 shadow-md border border-sky-900/10 space-y-6 mt-4">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 bg-sky-100 text-sky-900 rounded-2xl flex items-center justify-center mx-auto">
                <User className="w-7 h-7" />
              </div>
              <h1 className="text-2xl font-extrabold text-stone-900">¡Bienvenido/a!</h1>
              <p className="text-sm text-stone-600">
                Puedes ingresar tu nombre o apodo, o continuar sin identificarte.
              </p>
            </div>

            <form onSubmit={handleRegistro} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1.5">
                  Tu nombre o apodo <span className="normal-case tracking-normal text-stone-400">(opcional)</span>
                </label>
                <input
                  type="text"
                  autoFocus
                  value={visitante}
                  onChange={(e) => setVisitante(e.target.value)}
                  className="w-full border-2 border-stone-300 focus:border-sky-800 rounded-2xl px-4 py-3.5 text-base focus:outline-none"
                  placeholder="Nombre o apodo"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-sky-800 hover:bg-sky-900 text-white font-bold py-3.5 rounded-2xl shadow-md transition"
              >
                Continuar
              </button>

              <button
                type="button"
                onClick={continuarSinNombre}
                className="w-full border-2 border-stone-300 bg-white hover:bg-stone-50 text-stone-700 font-bold py-3.5 rounded-2xl transition"
              >
                Continuar sin nombre
              </button>
            </form>
          </div>
        )}

        {/* PASO  2: VIDEO INTRODUCTORIO */}
        {pantalla === 'video' && (
          <div className="bg-stone-950 text-white rounded-3xl overflow-hidden shadow-xl space-y-4 p-4">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-sky-300 uppercase tracking-wider flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5" /> Introducción Histórica
              </span>
              <button
                onClick={() => setPantalla('galeria')}
                className="text-xs bg-white/15 hover:bg-white/25 text-white px-3 py-1 rounded-full font-medium transition"
              >
                Saltar video →
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden bg-black aspect-video">
              {videoUrl ? (
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  autoPlay
                  playsInline
                  onEnded={() => setPantalla('galeria')}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[360px] relative overflow-hidden bg-[#14263d]">
                  {VIAJE_BELLA_VISTA.map((escena, index) => {
                    if (index !== escenaIntro) return null;
                    const personaje = personajes.find((p) => p.id === escena.personajeId);
                    return (
                      <div key={escena.anio + escena.titulo} className="absolute inset-0">
                        <div className="absolute inset-0 transition-opacity duration-700">
                          {personaje?.foto ? (
                            <img
                              src={personaje.foto}
                              onError={(event) => { event.currentTarget.src = getAvatarFallback(personaje.nombre); }}
                              alt={personaje.nombre}
                              className="w-full h-full object-cover opacity-35 scale-105"
                            />
                          ) : null}
                          <div className="absolute inset-0 bg-gradient-to-t from-[#17110d] via-[#17110d]/75 to-[#17110d]/25" />
                        </div>

                        <div className="absolute inset-0 flex flex-col justify-between p-6 sm:p-8">
                          <div className="flex items-center justify-between">
                            <span className="text-xs sm:text-sm font-bold tracking-[0.28em] text-sky-300 uppercase">
                              {escena.anio}
                            </span>
                            <span className="text-[11px] text-sky-100/70">
                              {escenaIntro + 1} / {VIAJE_BELLA_VISTA.length}
                            </span>
                          </div>

                          <div className="max-w-xl">
                            <div className="w-14 h-1 bg-sky-400 mb-4" />
                            <h2 className="text-2xl sm:text-4xl font-extrabold text-white leading-tight">
                              {escena.titulo}
                            </h2>
                            <p className="mt-3 text-sm sm:text-base text-sky-50/90 leading-relaxed">
                              {escena.texto}
                            </p>
                            {personaje && (
                              <p className="mt-4 text-xs uppercase tracking-wider text-sky-300 font-bold">
                                {personaje.nombre}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-3">
                            <Volume2 className={`w-4 h-4 ${narracionActiva ? 'text-sky-300 animate-pulse' : 'text-stone-400'}`} />
                            <span className="text-xs text-stone-300">
                              {narracionActiva ? 'Narración en curso' : 'Preparando narración'}
                            </span>
                          </div>
                        </div>

                        <div className="absolute bottom-0 left-0 h-1 bg-sky-400 transition-all duration-[18000ms] ease-linear" style={{ width: `${((escenaIntro + 1) / VIAJE_BELLA_VISTA.length) * 100}%` }} />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <p className="text-xs text-stone-300 text-center px-2">
              Al finalizar el video se abrirá automáticamente la galería de los {personajesActivos.length} protagonistas.
            </p>
          </div>
        )}

        {/* PASO 3: GALERÍA DE PERSONAJES HISTÓRICOS */}
        {pantalla === 'galeria' && (
          <div className="space-y-5 pb-24">
            <div className="text-center">
              <h2 className="text-2xl font-extrabold text-stone-900">
                Protagonistas de Nuestra Historia
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                Toca cada retrato para leer o escuchar su historia, calificar y dejar tu aporte.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-5">
              {personajesHistoricosActivos.map((p) => {
                return (
                  <button
                    key={p.id}
                    onClick={() => abrirDetallePersonaje(p.id)}
                    className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-md border border-sky-900/15 text-left flex flex-col transition group"
                  >
                    <div className="aspect-[4/5] w-full bg-[#eaf1f5] overflow-hidden relative">
                      <img
                        src={p.foto || getAvatarFallback(p.nombre)}
                        onError={(e) => {
                          e.currentTarget.src = getAvatarFallback(p.nombre);
                        }}
                        alt={p.nombre}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between">
                      {p.periodo && (
                        <div className="mb-2 rounded-lg border border-sky-700/25 bg-sky-50 px-2 py-1.5 text-center text-[9px] font-extrabold leading-tight text-sky-900">
                          {p.periodo}
                        </div>
                      )}
                      <div>
                        <h3 className="mt-0.5 line-clamp-2 text-sm font-bold leading-snug text-stone-900">{p.nombre}</h3>
                        <p className="mt-1 text-xs text-sky-800 font-medium">{p.eje}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-stone-600">{p.resena}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* BARRA FLOTANTE PARA IR AL RANKING FINAL */}
            <div className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-stone-200 p-3 z-20">
              <div className="max-w-lg mx-auto">
                <button
                  onClick={iniciarRankingFinal}
                  disabled={!modulosVisitados.includes('historico')}
                  className="w-full bg-[#173a56] hover:bg-stone-800 text-sky-50 font-bold py-3.5 px-4 rounded-2xl shadow-lg flex items-center justify-center gap-2 transition"
                >
                  <Award className="w-5 h-5 text-sky-400" />
                  {modulosVisitados.includes('historico')
                    ? 'Ordenar personajes históricos por relevancia'
                    : 'Recorre todos los perfiles para continuar'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PASO 3.1: PERSONAJES ACTUALES */}
        {pantalla === 'galeriaActual' && (
          <div className="space-y-5 pb-24">
            <div className="text-center">
              <span className="mb-2 inline-flex rounded-full border border-sky-700/15 bg-sky-50 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-sky-800">
                Voces y referentes del presente
              </span>
              <h2 className="text-2xl font-extrabold text-stone-900">Personajes actuales</h2>
              <p className="mt-1 text-sm text-stone-600">
                Conoce a quienes participan hoy en la vida pública, cultural y comunitaria de Bella Vista.
              </p>
            </div>

            {personajesActualesActivos.length > 0 ? (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5">
                {personajesActualesActivos.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => abrirDetallePersonaje(p.id)}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-sky-900/15 bg-white text-left shadow-sm transition hover:-translate-y-1 hover:shadow-md"
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#eaf1f5]">
                      <img
                        src={p.foto || getAvatarFallback(p.nombre)}
                        onError={(e) => { e.currentTarget.src = getAvatarFallback(p.nombre); }}
                        alt={p.nombre}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between">
                      {p.periodo && (
                        <div className="mb-2 rounded-lg border border-sky-700/25 bg-sky-50 px-2 py-1.5 text-center text-[9px] font-extrabold leading-tight text-sky-900">
                          {p.periodo}
                        </div>
                      )}
                      <div>
                        <h3 className="mt-0.5 line-clamp-2 text-sm font-bold leading-snug text-stone-900">{p.nombre}</h3>
                        <span className="mt-1 block line-clamp-2 text-[10px] font-bold uppercase tracking-wider text-sky-800">{p.eje}</span>
                      </div>
                      <div className="mt-2 border-t border-stone-100 pt-2 text-right text-[11px] text-stone-500">Ver perfil</div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-sky-900/20 bg-white p-8 text-center text-sm text-stone-600">
                Todavía no hay personajes actuales activos. Puedes agregarlos desde el panel de gestión.
              </div>
            )}

            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 p-3 backdrop-blur">
              <div className="mx-auto max-w-lg">
                <button
                  onClick={iniciarRankingFinal}
                  disabled={!modulosVisitados.includes('actual') || !rankingHistoricoConfirmado}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#173a56] px-4 py-3.5 font-bold text-sky-50 shadow-lg transition hover:bg-stone-800"
                >
                  <Award className="h-5 w-5 text-sky-400" />
                  Finalizar y ordenar por relevancia
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PASO 4: DETALLE DEL PERSONAJE, AUDIO, PALABRAS CLAVE Y COMENTARIOS */}
        {pantalla === 'detalle' && personajeSeleccionado && (
          <div className="space-y-5 pb-10">
            <button
              onClick={() => setPantalla(personajeSeleccionado.tipo === 'actual' ? 'galeriaActual' : 'galeria')}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-sky-900 hover:underline"
            >
              <ChevronLeft className="w-4 h-4" />
              Volver
            </button>

            <article className="overflow-hidden rounded-[2rem] border border-sky-900/10 bg-white shadow-[0_18px_48px_rgba(20,38,61,0.12)] md:grid md:grid-cols-[0.9fr_1.1fr]">
              <div className="relative flex min-h-[320px] items-center justify-center bg-gradient-to-br from-slate-100 via-white to-sky-100 px-5 py-6 sm:min-h-[440px] md:min-h-[560px]">
                <img
                  src={personajeSeleccionado.foto || getAvatarFallback(personajeSeleccionado.nombre)}
                  onError={(e) => {
                    e.currentTarget.src = getAvatarFallback(personajeSeleccionado.nombre);
                  }}
                  alt={personajeSeleccionado.nombre}
                  className="max-h-[72vh] w-full object-contain drop-shadow-[0_18px_24px_rgba(20,38,61,0.16)]"
                />
              </div>

              <div className="flex flex-col justify-center space-y-4 p-5 sm:p-8">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-800">
                    {personajeSeleccionado.eje}
                  </span>
                  <h1 className="text-2xl font-extrabold text-stone-900 mt-1">
                    {personajeSeleccionado.nombre}
                  </h1>
                  {personajeSeleccionado.tipo === 'actual' && personajeSeleccionado.periodo && (
                    <div className="mt-2 w-fit rounded-full border border-sky-700/25 bg-sky-50 px-3 py-1.5 text-xs font-extrabold text-sky-900">
                      {personajeSeleccionado.periodo}
                    </div>
                  )}
                </div>

                {/* BOTÓN ESCUCHAR RESEÑA */}
                <button
                  onClick={() => toggleLecturaVoz(personajeSeleccionado)}
                  className={`w-full py-3 px-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition ${
                    hablando
                      ? 'bg-red-600 text-white'
                      : 'bg-sky-100 hover:bg-sky-200 text-sky-950'
                  }`}
                >
                  {hablando ? (
                    <>
                      <Square className="w-4 h-4 fill-current" />
                      Detener narración
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-5 h-5" />
                      Escuchar Reseña en Audio
                    </>
                  )}
                </button>

                <div className="space-y-3 text-sm text-stone-700 leading-relaxed">
                  <p>{personajeSeleccionado.resena}</p>
                  {personajeSeleccionado.legado && (
                    <div className="bg-[#f1f6f8] border-l-4 border-sky-800 p-3.5 rounded-r-xl">
                      <span className="font-bold text-sky-950 block text-xs uppercase tracking-wider mb-1">
                        Su Legado
                      </span>
                      <p className="text-stone-800">{personajeSeleccionado.legado}</p>
                    </div>
                  )}
                </div>
              </div>
            </article>

            {/* FORMULARIO DE CALIFICACIÓN, PALABRAS RELACIONADAS Y COMENTARIO */}
            {!mostrarResumenValoracion ? <form
              onSubmit={enviarInteraccion}
              className="bg-white rounded-3xl p-5 shadow-md border border-sky-900/15 space-y-4"
            >
              <h3 className="font-bold text-base text-stone-900">
                Tu valoración sobre {personajeSeleccionado.nombre}
              </h3>

              {/* ESTRELLAS */}
              <div>
                <span className="text-xs font-semibold text-stone-600 block mb-1.5">
                  Calificación:
                </span>
                <button
                  type="button"
                  onClick={() => setCalificacion(0)}
                  aria-pressed={calificacion === 0}
                  className={`mb-2 rounded-full border px-3 py-1.5 text-xs font-bold transition ${calificacion === 0 ? 'border-sky-800 bg-sky-800 text-white' : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100'}`}
                >
                  0 estrellas
                </button>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      type="button"
                      key={num}
                      onClick={() => setCalificacion(num)}
                      aria-label={`Calificar con ${num} ${num === 1 ? 'estrella' : 'estrellas'}`}
                      aria-pressed={calificacion === num}
                      className="p-1 focus:outline-none"
                    >
                      <Star
                        className={`w-7 h-7 ${
                          num <= calificacion
                            ? 'text-sky-500 fill-sky-500'
                            : 'text-stone-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* PALABRAS RELACIONADAS SELECCIONABLES */}
              <div>
                <span className="text-xs font-semibold text-stone-600 flex items-center gap-1 mb-2">
                  <Tag className="w-3.5 h-3.5 text-sky-800" />
                  Señala palabras relacionadas con este personaje:
                </span>
                <div className="flex flex-wrap gap-2">
                  {(personajeSeleccionado.palabras || []).map((palabra) => {
                    const activa = palabrasSeleccionadas.includes(palabra);
                    return (
                      <button
                        type="button"
                        key={palabra}
                        onClick={() => togglePalabra(palabra)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                          activa
                            ? 'bg-sky-800 text-white border-sky-800 shadow-sm'
                            : 'bg-stone-100 text-stone-700 border-stone-300 hover:bg-stone-200'
                        }`}
                      >
                        {activa ? '✓ ' : '+ '}
                        {palabra}
                      </button>
                    );
                  })}
                </div>
                {palabrasSeleccionadas
                  .filter((palabra) => !(personajeSeleccionado.palabras || []).includes(palabra))
                  .map((palabra) => (
                    <button
                      type="button"
                      key={`personalizada-${palabra}`}
                      onClick={() => togglePalabra(palabra)}
                      className="mt-2 mr-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900"
                      aria-label={`Quitar palabra personalizada ${palabra}`}
                    >
                      Tu palabra: {palabra} ×
                    </button>
                  ))}
                <div className="mt-3">
                  <label htmlFor="palabra-personalizada" className="mb-1.5 block text-xs font-semibold text-stone-600">
                    Agrega una palabra propia que también represente al personaje:
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="palabra-personalizada"
                      type="text"
                      maxLength={35}
                      value={palabraPersonalizadaInput}
                      onChange={(event) => setPalabraPersonalizadaInput(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          agregarPalabraPersonalizada();
                        }
                      }}
                      placeholder="Escribe una palabra"
                      className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-sky-800 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={agregarPalabraPersonalizada}
                      disabled={!palabraPersonalizadaInput.trim() || palabrasSeleccionadas.some((palabra) => !(personajeSeleccionado.palabras || []).includes(palabra))}
                      className="rounded-xl bg-sky-800 px-3 py-2 text-xs font-bold text-white transition hover:bg-sky-900 disabled:cursor-not-allowed disabled:bg-stone-300"
                    >
                      Agregar
                    </button>
                  </div>
                  <p className="mt-1 text-[10px] text-stone-500">Puedes aportar una palabra adicional por cada valoración.</p>
                </div>
              </div>

              {/* COMENTARIO ESCRITO */}
              <div>
                <label className="text-xs font-semibold text-stone-600 block mb-1.5">
                  Comentario o reflexión (opcional):
                </label>
                <textarea
                  rows={3}
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                  placeholder="Escribe qué representa este personaje para Bella Vista..."
                  className="w-full border border-stone-300 rounded-2xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-sky-800"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-sky-800 hover:bg-sky-900 text-white font-bold py-3 rounded-2xl shadow transition"
              >
                Revisar valoración
              </button>
            </form> : (
              <section className="rounded-3xl border border-sky-900/15 bg-white p-5 shadow-md space-y-4" aria-live="polite">
                <h3 className="text-lg font-extrabold text-stone-900">Revisa tu valoración</h3>
                <p className="text-sm text-stone-600">Confirma que todo esté bien. Tu aporte se enviará después de confirmar.</p>
                <div className="rounded-2xl bg-[#f1f6f8] p-4 space-y-2 text-sm text-stone-800">
                  <p><strong>Personaje:</strong> {personajeSeleccionado.nombre}</p>
                  <p><strong>Calificación:</strong> {calificacion === 0 ? '0 estrellas' : `${'★'.repeat(calificacion)}${'☆'.repeat(5 - calificacion)} (${calificacion}/5)`}</p>
                  <p><strong>Palabras:</strong> {palabrasSeleccionadas.length ? palabrasSeleccionadas.join(', ') : 'Sin palabras seleccionadas'}</p>
                  <p><strong>Comentario:</strong> {comentario.trim() || 'Sin comentario'}</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button type="button" onClick={() => setMostrarResumenValoracion(false)} className="flex-1 rounded-2xl border border-stone-300 py-3 font-bold text-stone-700">Volver y editar</button>
                  <button type="button" onClick={confirmarInteraccion} className="flex-1 rounded-2xl bg-sky-800 py-3 font-bold text-white">Confirmar y enviar</button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* PASO 5: RANKING FINAL ORDENADO POR RELEVANCIA */}
        {pantalla === 'ranking' && (
          <div className="space-y-5 pb-10">
            <button
              onClick={() => setPantalla('galeriaActual')}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-sky-900 hover:underline"
            >
              <ChevronLeft className="w-4 h-4" />
              Volver a la galería
            </button>

            <div className="bg-white rounded-3xl p-5 shadow-md border border-sky-900/15 space-y-2">
              <h2 className="text-xl font-extrabold text-stone-900">
                {tipoRanking === 'actual'
                  ? 'Ordena por Relevancia del Presente'
                  : 'Ordena por Relevancia Histórica'}
              </h2>
              <p className="text-xs text-stone-600">
                {tipoRanking === 'actual'
                  ? 'Usa las flechas para ubicar arriba (puesto #1) a quienes consideres más relevantes en la actualidad de Bella Vista.'
                  : 'Usa las flechas para ubicar arriba (puesto #1) a quienes consideres más relevantes para la historia de Bella Vista.'}
              </p>

              <div className="space-y-2 pt-3">
                {ordenRanking.map((id, index) => {
                  const p = [...personajesHistoricosActivos, ...personajesActualesActivos]
                    .find((item) => item.id === id);
                  if (!p) return null;
                  return (
                    <div
                      key={id}
                      className="flex items-center gap-3 bg-[#f1f6f8] border border-sky-900/15 p-2.5 rounded-2xl"
                    >
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${
                          index === 0
                            ? 'bg-sky-500 text-white'
                            : index === 1
                            ? 'bg-stone-500 text-white'
                            : index === 2
                            ? 'bg-sky-800 text-white'
                            : 'bg-stone-200 text-stone-700'
                        }`}
                      >
                        {index + 1}
                      </span>

                      <img
                        src={p.foto || getAvatarFallback(p.nombre)}
                        onError={(e) => { e.currentTarget.src = getAvatarFallback(p.nombre); }}
                        alt={p.nombre}
                        className="h-12 w-12 shrink-0 rounded-xl object-cover"
                      />

                      <span className="min-w-0 flex-1 text-sm font-bold text-stone-900">{p.nombre}</span>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moverEnRanking(index, -1)}
                          disabled={index === 0}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-sky-900/15 bg-white text-sky-900 shadow-sm transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-30"
                          title={`Subir a ${p.nombre}`}
                          aria-label={`Subir a ${p.nombre}`}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moverEnRanking(index, 1)}
                          disabled={index === ordenRanking.length - 1}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-sky-900/15 bg-white text-sky-900 shadow-sm transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-30"
                          title={`Bajar a ${p.nombre}`}
                          aria-label={`Bajar a ${p.nombre}`}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={confirmarRankingFinal}
                className="w-full mt-4 bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-3.5 rounded-2xl shadow-md transition"
              >
                Confirmar Votación y Finalizar

              </button >
            </div>
          </div>
        )}

        {/* PASO 6: PANTALLA DE CIERRE */}
        {pantalla === 'gracias' && (
          <div className="bg-white rounded-3xl p-7 shadow-md border border-sky-900/15 text-center space-y-5 mt-6">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h2 className="text-2xl font-extrabold text-stone-900">
              ¡Muchas gracias{visitante.trim() ? `, ${visitante.trim()}` : ''}!
            </h2>
            <p className="text-sm text-stone-600">
              Tu recorrido, tus palabras seleccionadas y tu orden de relevancia ya quedaron registrados en la memoria colectiva de Bella Vista.
            </p>
            {ordenRanking.length > 0 && (
              <div className="space-y-2 text-left">
                <p className="text-center text-[11px] font-bold uppercase tracking-[0.16em] text-sky-800">
                  Tus principales referentes
                </p>
                {ordenRanking.slice(0, 3).map((id, index) => {
                  const p = [...personajesHistoricosActivos, ...personajesActualesActivos]
                    .find((item) => item.id === id);
                  if (!p) return null;
                  return (
                    <div key={id} className="flex items-center gap-3 rounded-2xl border border-sky-900/10 bg-[#f1f6f8] p-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-800 text-xs font-extrabold text-white">
                        {index + 1}
                      </span>
                      <img
                        src={p.foto || getAvatarFallback(p.nombre)}
                        onError={(e) => { e.currentTarget.src = getAvatarFallback(p.nombre); }}
                        alt={p.nombre}
                        className="h-12 w-12 shrink-0 rounded-xl object-cover"
                      />
                      <span className="text-sm font-bold text-stone-900">{p.nombre}</span>
                    </div>
                  );
                })}
              </div>
            )}
            <button
              onClick={volverAlInicio}
              className="w-full bg-[#173a56] text-sky-50 font-bold py-3.5 rounded-2xl"
            >
              Nuevo Visitante (Volver al QR)
            </button>
          </div>
        )}
      </main>

      {/* MODAL DE INGRESO A ROLES ADMIN / EDITOR */}
      {mostrarLoginModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-login"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setMostrarLoginModal(false);
              setUsuarioInput('');
              setClaveInput('');
              setErrorClave('');
            }
          }}
        >
          <form
            onSubmit={handleLoginRol}
            className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between text-stone-900">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-sky-800" />
                <h3 id="titulo-login" className="text-lg font-bold">Iniciar sesión</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMostrarLoginModal(false);
                  setUsuarioInput('');
                  setClaveInput('');
                  setErrorClave('');
                }}
                className="rounded-full p-1.5 text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
                aria-label="Cerrar ventana de inicio de sesión"
                title="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-stone-600">
              Ingresa con tu usuario y contraseña asignados.
            </p>
            <input
              type="text"
              required
              autoComplete="username"
              value={usuarioInput}
              onChange={(e) => setUsuarioInput(e.target.value)}
              placeholder="Nombre de usuario"
              className="w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-700"
            />
            <div className="relative">
              <input
                type={mostrarClaveLogin ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={claveInput}
                onChange={(e) => setClaveInput(e.target.value)}
                placeholder="Contraseña"
                className="w-full rounded-xl border border-stone-300 px-4 py-2.5 pr-12 text-sm focus:outline-none focus:ring-2 focus:ring-sky-700"
              />
              <button
                type="button"
                onClick={() => setMostrarClaveLogin((visible) => !visible)}
                aria-label={mostrarClaveLogin ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={mostrarClaveLogin}
                title={mostrarClaveLogin ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute inset-y-0 right-2 flex w-9 items-center justify-center rounded-lg text-stone-500 transition hover:bg-stone-100 hover:text-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-700"
              >
                {mostrarClaveLogin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errorClave && <p className="text-xs font-medium text-red-600">{errorClave}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setMostrarLoginModal(false);
                  setUsuarioInput('');
                  setClaveInput('');
                  setErrorClave('');
                }}
                className="rounded-xl px-4 py-2 text-sm text-stone-600 hover:bg-stone-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-sky-800 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-900"
              >
                Iniciar sesión
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// Recurso local usado por el módulo introductorio.
const VIDEO_DEFAULT = '/video-intro/Viaje%20en%20el%20tiempo%20desde%20Bella%20Vista.mp4';

const VIAJE_BELLA_VISTA = [
  {
    anio: 'Inicio',
    titulo: 'Una ciudad, muchas historias',
    texto: 'Las ciudades no nacen solamente de sus calles, sus edificios o sus paisajes. Nacen también de los sueños, del esfuerzo y de las acciones de quienes las habitan. Bella Vista, en el corazón de Tucumán, guarda entre sus calles una historia que merece ser contada. Una historia que comenzó hace muchos años y que fue creciendo con el trabajo, las ideas y el compromiso de generaciones.',
    personajeId: null
  },
  {
    anio: 'El pasado',
    titulo: 'Los orígenes',
    texto: 'Desde aquellos primeros tiempos, cuando el ferrocarril abrió nuevos caminos y la industria azucarera comenzó a marcar el rumbo de la región, Bella Vista fue construyendo su identidad. Fueron años de transformaciones, de crecimiento y de desafíos. Y en cada etapa hubo personas que, con su trabajo, sus conocimientos, sus iniciativas y sus sueños, contribuyeron a escribir nuevas páginas de nuestra historia.',
    personajeId: 'p4'
  },
  {
    anio: 'Las personas',
    titulo: 'El corazón de la historia',
    texto: 'Algunos dejaron su huella en la educación. Otros, en la cultura, el deporte, el trabajo, las instituciones, la vida social o el desarrollo de nuestra comunidad. Sus nombres forman parte de nuestra memoria colectiva. Sus acciones trascendieron su tiempo y permanecen, de distintas maneras, en la ciudad que hoy conocemos. Porque detrás de cada transformación hubo personas. Personas que imaginaron, que construyeron, que enseñaron, que trabajaron y que abrieron caminos para las generaciones que vendrían.',
    personajeId: 'p11'
  },
  {
    anio: 'El presente',
    titulo: 'La memoria continúa',
    texto: 'Hoy, Bella Vista sigue creciendo. Sus paisajes, sus espacios, sus instituciones y su gente son testimonio de una historia que no se detiene. Mirar nuestro pasado no significa solamente recordar lo que fuimos. Significa comprender quiénes somos y reconocer a quienes hicieron posible llegar hasta aquí.',
    personajeId: 'p8'
  },
  {
    anio: 'Cierre',
    titulo: 'Introducción a la charla',
    texto: 'Esta historia tiene muchos protagonistas. Algunos son ampliamente recordados; otros merecen volver a ocupar un lugar en nuestra memoria. Hoy queremos detenernos en sus vidas, conocer sus trayectorias y reconocer sus aportes. Porque una ciudad también se construye recordando a quienes la hicieron grande. Bella Vista: una historia compartida, muchas vidas que dejaron huella.',
    personajeId: 'p1'
  }
];







