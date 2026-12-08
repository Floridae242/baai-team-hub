const workspaceFallback = '/#overview';

function workspaceReturn(value: unknown): string {
  if (typeof value !== 'string' || value.length > 1600) return workspaceFallback;
  const route = /^\/#(overview|knowledge|aar|my-knowledge|community|ctc|ndp|skills)(?:\?([^#\s\\\x00-\x1f\x7f]*))?$/.exec(value);
  if (!route || route[0] !== value) return workspaceFallback;
  const params = new URLSearchParams(route[2]);
  return '/#' + route[1] + (params.size ? '?' + params : '');
}

function workspaceLoginPath(value: unknown, status?: string): string {
  const params = new URLSearchParams();
  const next = workspaceReturn(value);
  if (status) params.set('signin', status);
  if (next !== workspaceFallback) params.set('next', next);
  return '/login' + (params.size ? '?' + params : '');
}
