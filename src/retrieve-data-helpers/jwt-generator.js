import JWT from 'jsrsasign';
import { v4 as uuid } from 'uuid';
import privKey from '../../keys/ecprivkey.pem';

/**
 * Generates a JWT for a CDS service call, given the audience (the URL endpoint). The JWT is signed using a private key stored on the repository.
 *
 * Note: In production environments, the JWT should be signed on a secured server for best practice. The private key is exposed on the repository
 * as it is an open source client-side project and tool.
 *
 * Heartcare EHR: the issuer is the site the EHR is served from, and the public key is served by the same site at
 * /.well-known/jwks.json (build/.well-known/jwks.json). The key pair is the EHR's own, not the public sandbox's.
 * @param {*} audience - URL endpoint acting as the audience
 */
export const KEY_ID = '16b1c5ab-77f7-4d94-8d81-a97eab64cbf1';

export function issuer() {
  return window.location.origin;
}

function generateJWT(audience) {
  const jwtPayload = JSON.stringify({
    iss: issuer(),
    aud: audience,
    exp: Math.round((Date.now() / 1000) + 300),
    iat: Math.round((Date.now() / 1000)),
    jti: uuid(),
  });

  const jwtHeader = JSON.stringify({
    alg: 'ES384',
    typ: 'JWT',
    kid: KEY_ID,
    jku: `${issuer()}/.well-known/jwks.json`,
  });

  return JWT.jws.JWS.sign(null, jwtHeader, jwtPayload, privKey);
}

export default generateJWT;
