// One client for the whole app, as most apps have: every request goes through it
export function getJSON<T>(path: string): Promise<T> {
  return fetch(path).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<T>; });
}

// the same through XMLHttpRequest, as older clients (and axios in a browser) send it
export function getXHR<T>(path: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('GET', path);
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve(JSON.parse(x.responseText) as T) : reject(new Error(String(x.status))));
    x.onerror = () => reject(new Error('network'));
    x.send();
  });
}
