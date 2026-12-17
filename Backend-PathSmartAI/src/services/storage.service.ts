import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Readable } from "stream";
import { env } from "../config/env";

export interface StorageFile {
  storagePath: string;
  storedFileName: string;
  fileUrl: string;
}

/** Central storage boundary. Local disk is for development only. */
export class StorageService {
  private static get useSupabase() { return env.STORAGE_PROVIDER === "supabase"; }
  private static get supabaseBase() {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase Storage is not configured");
    return `${env.SUPABASE_URL.replace(/\/$/, "")}/storage/v1`;
  }
  private static headers(extra: Record<string, string> = {}) {
    return { Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: env.SUPABASE_SERVICE_ROLE_KEY || "", ...extra };
  }
  private static safeSegment(value: string) {
    const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!cleaned || cleaned === "." || cleaned === "..") throw new Error("Invalid storage path segment");
    return cleaned;
  }
  private static safeExtension(extension: string) {
    const value = extension.toLowerCase().replace(/[^a-z0-9.]/g, "");
    return value.startsWith(".") ? value.slice(0, 16) : `.${value.slice(0, 15)}`;
  }
  // Only UUID-based Knowledge Hub paths may be signed through the media route.
  static isArticlePath(key: string) {
    return /^(?:[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/){0,2}[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.[a-z0-9]{1,12}$/i.test(key);
  }
  static async saveArticle(key: string, buffer: Buffer) {
    if (!this.useSupabase || !this.isArticlePath(key)) throw new Error("Invalid article storage configuration or path");
    const ext = key.split(".").pop()!;
    const types: Record<string,string> = {
      png:"image/png", jpg:"image/jpeg", jpeg:"image/jpeg", webp:"image/webp",
      gif:"image/gif", pdf:"application/pdf", mp4:"video/mp4", webm:"video/webm"
    };
    const result = await fetch(this.supabaseBase + "/object/" + encodeURIComponent(env.SUPABASE_STORAGE_BUCKET) + "/knowledge/" + key, {
      method:"POST", headers:this.headers({"Content-Type":types[ext] || "application/octet-stream", "x-upsert":"false"}),
      body:new Uint8Array(buffer)
    });
    if (!result.ok) throw new Error("Article upload failed (" + result.status + ")");
  }
  static async saveFile(buffer: Buffer, workspaceId: string, subDir: string, extension: string): Promise<StorageFile> {
    const storedFileName = `${crypto.randomUUID()}${this.safeExtension(extension)}`;
    const folder = `workspace/${this.safeSegment(workspaceId)}/assets/${this.safeSegment(subDir)}`;
    const storagePath = `${folder}/${storedFileName}`;
    if (!this.useSupabase) {
      const uploadDir = path.join(process.cwd(), "uploads", "assets", workspaceId, subDir);
      await fs.promises.mkdir(uploadDir, { recursive: true });
      const localPath = path.join(uploadDir, storedFileName);
      await fs.promises.writeFile(localPath, buffer);
      return { storagePath: localPath, storedFileName, fileUrl: `/uploads/assets/${workspaceId}/${subDir}/${storedFileName}` };
    }
    const response = await fetch(`${this.supabaseBase}/object/${encodeURIComponent(env.SUPABASE_STORAGE_BUCKET)}/${storagePath}`, {
      method: "POST", headers: this.headers({ "Content-Type": "application/octet-stream", "x-upsert": "false" }), body: new Uint8Array(buffer),
    });
    if (!response.ok) throw new Error(`Storage upload failed (${response.status})`);
    return { storagePath, storedFileName, fileUrl: await this.getSignedUrl(storagePath) };
  }
  static async deleteFile(storagePath: string): Promise<void> {
    if (!this.useSupabase) { if (fs.existsSync(storagePath)) await fs.promises.unlink(storagePath); return; }
    const response = await fetch(`${this.supabaseBase}/object/${encodeURIComponent(env.SUPABASE_STORAGE_BUCKET)}`, {
      method: "DELETE", headers: this.headers({ "Content-Type": "application/json" }), body: JSON.stringify({ prefixes: [storagePath] }),
    });
    if (!response.ok && response.status !== 404) throw new Error(`Storage delete failed (${response.status})`);
  }
  static async getBuffer(storagePath: string): Promise<Buffer | null> {
    if (!this.useSupabase) { if (!fs.existsSync(storagePath)) return null; return fs.promises.readFile(storagePath); }
    const response = await fetch(`${this.supabaseBase}/object/${encodeURIComponent(env.SUPABASE_STORAGE_BUCKET)}/${storagePath}`, { headers: this.headers() });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Storage download failed (${response.status})`);
    return Buffer.from(await response.arrayBuffer());
  }
  static async getSignedUrl(storagePath: string): Promise<string> {
    if (!this.useSupabase) return storagePath;
    const response = await fetch(`${this.supabaseBase}/object/sign/${encodeURIComponent(env.SUPABASE_STORAGE_BUCKET)}/${storagePath}`, {
      method: "POST", headers: this.headers({ "Content-Type": "application/json" }), body: JSON.stringify({ expiresIn: env.STORAGE_SIGNED_URL_TTL_SECONDS }),
    });
    if (!response.ok) throw new Error(`Signed URL generation failed (${response.status})`);
    const data = await response.json() as { signedURL?: string };
    if (!data.signedURL) throw new Error("Storage provider returned no signed URL");
    return `${env.SUPABASE_URL!.replace(/\/$/, "")}/storage/v1${data.signedURL}`;
  }
  static async getFileStream(storagePath: string): Promise<Readable | null> {
    const buffer = await this.getBuffer(storagePath);
    return buffer ? Readable.from(buffer) : null;
  }
  static fileExists(storagePath: string): boolean { return !this.useSupabase && fs.existsSync(storagePath); }
  static resolveSafePath(baseDir: string, requestedPath: string): string {
    const resolved = path.resolve(baseDir, requestedPath);
    if (!resolved.startsWith(path.resolve(baseDir) + path.sep)) throw new Error("Path traversal detected");
    return resolved;
  }
}
