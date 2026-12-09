import { generateKeyPair, exportJWK, SignJWT, createLocalJWKSet } from "jose";

export const SB = "https://proj.supabase.co";
const { publicKey, privateKey } = await generateKeyPair("ES256");
const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "ES256", use: "sig" };
export const getKey = createLocalJWKSet({ keys: [jwk] });

export const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export function tokenFor(uid, email = "u@example.com", expiresIn = "10m") {
  return new SignJWT({ role: "authenticated", email })
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setSubject(uid).setIssuer(SB + "/auth/v1").setAudience("authenticated").setIssuedAt().setExpirationTime(expiresIn)
    .sign(privateKey);
}
