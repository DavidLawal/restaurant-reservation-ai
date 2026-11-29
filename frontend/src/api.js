// One place for every call to the backend.
// The login cookie is sent automatically because /api is on the same origin (see vite.config.js).

export class ApiError extends Error {
  constructor(message, status, errors = []) {
    super(message);
    this.status = status;
    this.errors = errors; // field-by-field problems from the validate middleware
  }
}

async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    // some responses have no JSON body
  }

  if (!res.ok) {
    throw new ApiError(data?.message || `Request failed (${res.status})`, res.status, data?.errors || []);
  }
  return data;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body ?? {}),
  patch: (path, body) => request('PATCH', path, body ?? {}),
  delete: (path) => request('DELETE', path),
};

// Turn an ApiError into one readable sentence for the user
export function errorText(err) {
  if (err instanceof ApiError && err.errors.length > 0) {
    return err.errors.map((e) => e.message).join('. ');
  }
  return err?.message || 'Something went wrong';
}

export const formatMoney = (n) => `$${Number(n).toFixed(2)}`;
