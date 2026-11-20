export const missingProductionSettings = env =>
  ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'DATABASE_URL'].filter(key => !env[key]?.trim());

export function readListenerConfig(env) {
  const onRender = env.RENDER === 'true';
  const configuredOrigin = env.APP_ORIGIN?.trim() || (onRender && env.RENDER_EXTERNAL_URL?.trim());
  if (!configuredOrigin) throw new Error('Missing APP_ORIGIN');
  const origin = new URL(configuredOrigin);
  if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/') {
    throw new Error('APP_ORIGIN must be an HTTPS origin without a path');
  }
  const port = Number(env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  return {origin, port, bindHost:onRender ? '0.0.0.0' : '127.0.0.1'};
}

export function readConfig(env) {
  const listener = readListenerConfig(env);
  const missing = missingProductionSettings(env);
  if (missing.length) throw new Error('Missing production settings: ' + missing.join(', '));
  const issuer = new URL(env.OIDC_ISSUER.trim());
  if (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.search || issuer.hash) {
    throw new Error('OIDC_ISSUER must be an HTTPS issuer URL');
  }
  const database = new URL(env.DATABASE_URL.trim());
  if (!['postgresql:', 'postgres:'].includes(database.protocol)) throw new Error('Invalid DATABASE_URL scheme');
  // Force TLS with certificate validation. Do not let URL options override it.
  if ([...database.searchParams.keys()].some(key => key.startsWith('ssl'))) throw new Error('Use DATABASE_CA_FILE for custom TLS trust');
  return { ...listener, issuer, database: database.href, caFile: env.DATABASE_CA_FILE,
    clientId: env.OIDC_CLIENT_ID, clientSecret: env.OIDC_CLIENT_SECRET };
}
