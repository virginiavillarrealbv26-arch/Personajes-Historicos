const API_URL = '/api/sync';

export const consultarEstadoCompartido = async () => {
  const response = await fetch(`${API_URL}?action=state`, { cache: 'no-store' });
  if (!response.ok) throw new Error('No se pudo consultar el almacenamiento compartido.');
  return response.json();
};

export const enviarAccionCompartida = async (action, data = {}) => {
  const response = await fetch(`${API_URL}?action=${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'No se pudo guardar la respuesta compartida.');
  return result;
};
