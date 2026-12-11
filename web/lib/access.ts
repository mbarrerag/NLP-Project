// Acceso restringido con un código compartido (ACCESS_CODE). Sin la variable, el sitio queda abierto (desarrollo).
export const ACCESS_COOKIE = 'horus_acceso';

export async function accessToken(code: string): Promise<string> {
  const data = new TextEncoder().encode(`horus-poc:${code}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
