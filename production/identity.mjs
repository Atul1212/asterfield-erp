import {createHash, randomBytes} from 'node:crypto';

export const newToken = () => randomBytes(32).toString('base64url');
const digest = token => createHash('sha256').update(token).digest('hex');
const isToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

export function identityStore(pool) {
  return {
    async startAttempt(attempt) {
      const token = newToken();
      await pool.query(`INSERT INTO erp_identity.login_attempt VALUES ($1,$2,$3,$4,now()+interval '10 minutes')`,
        [digest(token),attempt.state,attempt.nonce,attempt.verifier]);
      return token;
    },
    async takeAttempt(token) {
      if (!isToken(token)) return null;
      const {rows} = await pool.query(`DELETE FROM erp_identity.login_attempt
        WHERE digest=$1 RETURNING state,nonce,verifier,expiry > now() AS valid`, [digest(token)]);
      return rows[0]?.valid ? rows[0] : null;
    },
    async openSession(issuer, subject, previous) {
      const token = newToken();
      const {rows} = await pool.query(`WITH known AS (
        SELECT id FROM erp_identity.account a WHERE issuer=$1 AND subject=$2 AND active
        AND EXISTS (SELECT 1 FROM erp_identity.membership m WHERE m.account_id=a.id AND m.active)
      ), revoked AS (
        DELETE FROM erp_identity.session WHERE digest=$4 AND EXISTS (SELECT 1 FROM known)
      ), created AS (
        INSERT INTO erp_identity.session SELECT $3,id,now()+interval '8 hours' FROM known RETURNING account_id
      )
      INSERT INTO erp_identity.audit (account_id,action) SELECT account_id,'login' FROM created RETURNING 1`,
        [issuer,subject,digest(token),isToken(previous)?digest(previous):null]);
      return rows.length ? token : null;
    },
    async memberships(token) {
      if (!isToken(token)) return [];
      const {rows} = await pool.query(`SELECT a.id AS account_id,i.id AS institution_id,i.name AS institution,c.id AS campus_id,c.name AS campus,m.role
        FROM erp_identity.session s JOIN erp_identity.account a ON a.id=s.account_id AND a.active
        JOIN erp_identity.membership m ON m.account_id=a.id AND m.active
        JOIN erp_identity.institution i ON i.id=m.institution_id
        JOIN erp_identity.campus c ON c.institution_id=m.institution_id AND c.id=m.campus_id
        WHERE s.digest=$1 AND s.expiry>now() ORDER BY i.name,c.name,m.role`,[digest(token)]);
      return rows;
    },
    async closeSession(token) {
      if (!isToken(token)) return;
      await pool.query(`WITH revoked AS (DELETE FROM erp_identity.session WHERE digest=$1 RETURNING account_id)
        INSERT INTO erp_identity.audit (account_id,action) SELECT account_id,'logout' FROM revoked`, [digest(token)]);
    },
  };
}
