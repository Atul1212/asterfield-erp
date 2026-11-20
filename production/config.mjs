export function readConfig(env) {
  function required(key) {
    if (!env[key]?.trim()) throw new Error('Missing ' + key);
    return env[key];
  }
  const onRender = env.RENDER === 'true';
  const origin = new URL(env.APP_ORIGIN?.trim() || (onRender && env.RENDER_EXTERNAL_URL?.trim()) || required('APP_ORIGIN'));
  if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/') {
    throw new Error('APP_ORIGIN must be an HTTPS origin without a path');
  }
  const issuer = new URL(required('OIDC_ISSUER'));
  if (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.search || issuer.hash) {
    throw new Error('OIDC_ISSUER must be an HTTPS issuer URL');
  }
  const port = Number(env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const database = new URL(required('DATABASE_URL'));
  if (!['postgresql:', 'postgres:'].includes(database.protocol)) throw new Error('Invalid DATABASE_URL scheme');
  // Force TLS with certificate validation. Do not let URL options override it.
  if ([...database.searchParams.keys()].some(key => key.startsWith('ssl'))) throw new Error('Use DATABASE_CA_FILE for custom TLS trust');
  return { origin, issuer, port, bindHost: onRender ? '0.0.0.0' : '127.0.0.1', database: database.href, caFile: env.DATABASE_CA_FILE,
    clientId: required('OIDC_CLIENT_ID'), clientSecret: required('OIDC_CLIENT_SECRET') };
}
