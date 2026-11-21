import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { commerceRequest } from '~/lib/commerce-client';

type Intent = { id: string; status: string; username: string; image_url: string };
type Data = { connection: { username: string; expiresAt: number } | null; intents: Intent[] };
const status: Record<string, string> = {
  preparing: 'Preparando publicación…', dispatching: 'Enviando publicación…',
  published: 'Imagen publicada (simulación).', failed: 'No se envió la publicación. Puedes preparar un nuevo intento.',
  unknown: 'Resultado incierto. No vuelvas a publicar esta imagen hasta verificar el resultado.', cancelled: 'Publicación cancelada.',
};

export function InstagramPanel({ id, oauth, connectOnly }: { id: string; oauth: string | null; connectOnly: boolean }) {
  const url = `/api/commerces/${encodeURIComponent(id)}/instagram`;
  const [data, setData] = useState<Data>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    commerceRequest<Data>(url, 'GET', undefined, controller.signal).then(setData).catch(() => {
      if (!controller.signal.aborted) setMessage('No se pudo consultar Instagram.');
    });
    return () => controller.abort();
  }, [url]);

  const run = async (action?: string) => {
    setBusy(true);
    setMessage('');
    try {
      if (action === 'start') {
        const { authorize } = await commerceRequest<{ authorize: string }>(`${url}/start`, 'POST');
        window.location.assign(authorize);
        return;
      }
      if (action) {
        const result = await commerceRequest<Intent>(`${url}/${action}`, 'POST');
        if (action === 'prepare') setSelected(result.id);
      }
      setData(await commerceRequest<Data>(url));
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'No se pudo completar la acción. Consulta el estado antes de intentar de nuevo.');
    } finally { setBusy(false); }
  };

  const draft = data?.intents.find(item => item.status === 'draft' && (!selected || item.id === selected));
  const latest = data?.intents.find(item => item.status !== 'draft');
  const connection = data?.connection;
  const expired = !!connection && connection.expiresAt <= Date.now();
  return <Card className="mt-6">
    <CardHeader>
      <CardTitle>Vytrina Social · Instagram</CardTitle>
      <CardDescription>{connectOnly ? 'Solo conexión. La publicación está deshabilitada.' : 'Modo local simulado. No se conecta ni publica en una cuenta real.'}</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4" aria-busy={busy}>
      {oauth === 'error' && <p role="alert">No se completó la conexión. Inicia un flujo nuevo para intentarlo de nuevo.</p>}
      {message && <p role="alert">{message}</p>}
      {!data && !message && <p role="status">Consultando conexión…</p>}
      {data && <p role="status" className="break-words">{connection ? `${expired ? 'Conexión vencida:' : 'Cuenta conectada:'} @${connection.username}` : 'Sin cuenta conectada.'}</p>}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {data && (!connection || expired) && <Button disabled={busy} onClick={() => void run('start')}>{expired ? 'Volver a conectar' : 'Conectar Instagram'}</Button>}
        {!connectOnly && connection && !expired && <Button disabled={busy || ['dispatching','unknown'].includes(latest?.status ?? '')} onClick={() => void run('prepare')}>{draft ? 'Preparar nueva vista previa' : 'Preparar imagen'}</Button>}
        {connection && <Button variant="outline" disabled={busy} onClick={() => void run('disconnect')}>Desconectar</Button>}
        <Button variant="ghost" disabled={busy} onClick={() => void run()}>Actualizar estado</Button>
      </div>
      {!connectOnly && draft && !expired && <section aria-label="Vista previa de publicación" className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_1fr]">
        <img src={draft.image_url} alt="Ilustración geométrica de prueba de Vytrina Social" width={480} height={480} className="w-full max-w-56 rounded-lg border" />
        <div className="space-y-3 break-words">
          <p>Se publicará esta imagen en <strong>@{draft.username}</strong>.</p>
          <Button disabled={busy} onClick={() => void run(`confirm?intent=${encodeURIComponent(draft.id)}`)}>Confirmar publicación</Button>
        </div>
      </section>}
      {!connectOnly && latest && <p role="status">{status[latest.status]}</p>}
    </CardContent>
  </Card>;
}
