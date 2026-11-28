const TABLE_STATE = 'bv_shared_state';
const TABLE_SUBMISSIONS = 'bv_shared_submissions';

const sendJson = (res, status, body) => {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.json(body);
};

const getConfig = () => ({
  url: process.env.SUPABASE_URL?.replace(/\/$/, ''),
  key: process.env.SUPABASE_SERVICE_ROLE_KEY
});

const requestSupabase = async (path, options = {}) => {
  const { url, key } = getConfig();
  const headers = {
    apikey: key,
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  // Supabase secret API keys (sb_secret_*) belong in apikey only. Sending one
  // as a Bearer token makes the gateway try to parse it as a JWT and return 401.
  // Keep Bearer support for legacy service_role JWTs.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...options,
    headers
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Supabase respondió ${response.status}: ${detail}`);
  }
  const responseBody = await response.text();
  if (!responseBody) return null;
  return JSON.parse(responseBody);
};

const leerEstado = async () => {
  const rows = await requestSupabase(`${TABLE_STATE}?id=eq.global&select=payload`);
  return rows?.[0]?.payload || { participacionActiva: false, eventoActivo: null, historialEventos: [] };
};

const guardarEstado = async (payload) => {
  await requestSupabase(`${TABLE_STATE}?on_conflict=id`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id: 'global', payload, updated_at: new Date().toISOString() })
  });
};

const leerEnvios = async (eventoId) => requestSupabase(
  `${TABLE_SUBMISSIONS}?event_id=eq.${encodeURIComponent(eventoId)}&select=payload,kind&order=created_at.desc`
);

export default async function handler(req, res) {
  const { url, key } = getConfig();
  if (!url || !key) return sendJson(res, 200, { enabled: false });

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', 'https://personajeshistoricos.vercel.app');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }
  res.setHeader('Access-Control-Allow-Origin', 'https://personajeshistoricos.vercel.app');

  try {
    const action = req.query?.action;
    const estado = await leerEstado();

    if (req.method === 'GET' && action === 'state') {
      const envios = estado.eventoActivo?.id ? await leerEnvios(estado.eventoActivo.id) : [];
      return sendJson(res, 200, {
        enabled: true,
        participacionActiva: Boolean(estado.participacionActiva),
        eventoActivo: estado.eventoActivo || null,
        historialEventos: estado.historialEventos || [],
        interacciones: envios.filter((item) => item.kind === 'interaccion').map((item) => item.payload),
        rankings: envios.filter((item) => item.kind === 'ranking').map((item) => item.payload)
      });
    }

    if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método no permitido.' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

    if (action === 'start') {
      if (estado.participacionActiva) return sendJson(res, 409, { error: 'Ya hay un evento activo.' });
      if (!body.evento?.id || !body.evento?.nombre) return sendJson(res, 400, { error: 'Faltan datos del evento.' });
      const siguiente = { ...estado, participacionActiva: true, eventoActivo: body.evento };
      await guardarEstado(siguiente);
      return sendJson(res, 200, { enabled: true, ...siguiente });
    }

    if (action === 'submit') {
      if (!estado.participacionActiva || estado.eventoActivo?.id !== body.eventoId) {
        return sendJson(res, 409, { error: 'La ronda ya no está abierta. Actualiza la página.' });
      }
      if (!['interaccion', 'ranking'].includes(body.kind) || !body.payload?.id) {
        return sendJson(res, 400, { error: 'Respuesta inválida.' });
      }
      await requestSupabase(TABLE_SUBMISSIONS, {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ id: body.payload.id, event_id: body.eventoId, kind: body.kind, payload: body.payload })
      });
      return sendJson(res, 201, { saved: true });
    }

    if (action === 'close') {
      if (!estado.participacionActiva || !estado.eventoActivo?.id) {
        return sendJson(res, 409, { error: 'No hay un evento activo para cerrar.' });
      }
      const envios = await leerEnvios(estado.eventoActivo.id);
      const eventoCerrado = {
        ...estado.eventoActivo,
        ...body.detalle,
        cierre: body.detalle?.cierre || new Date().toISOString(),
        interacciones: envios.filter((item) => item.kind === 'interaccion').map((item) => item.payload),
        rankings: envios.filter((item) => item.kind === 'ranking').map((item) => item.payload)
      };
      const siguiente = {
        participacionActiva: false,
        eventoActivo: null,
        historialEventos: [eventoCerrado, ...(estado.historialEventos || [])]
      };
      await guardarEstado(siguiente);
      return sendJson(res, 200, { saved: true, eventoCerrado, ...siguiente });
    }

    return sendJson(res, 400, { error: 'Acción desconocida.' });
  } catch (error) {
    console.error('Error de sincronización compartida:', error);
    return sendJson(res, 500, { error: 'No se pudo sincronizar con la base compartida.' });
  }
}
