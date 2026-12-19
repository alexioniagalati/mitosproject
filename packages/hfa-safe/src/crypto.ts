import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export interface TextCipher {
  encrypt(plaintext: string): string;
  decrypt(payload: string): string;
}

/** AES-256-GCM for the optional, separately stored raw-feedback table. */
export class AesGcmTextCipher implements TextCipher {
  private readonly key: Buffer;
  constructor(base64Key: string) {
    this.key = Buffer.from(base64Key, "base64");
    if (this.key.length !== 32) throw new Error("HFA_TEXT_KEY must decode to exactly 32 bytes");
  }
  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(":");
  }
  decrypt(payload: string): string {
    const [version, ivValue, tagValue, encryptedValue] = payload.split(":");
    if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) throw new Error("Invalid encrypted feedback payload");
    const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(ivValue, "base64url"));
    decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8");
  }
}
