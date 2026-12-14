import { apiClient } from "@/services/apiClient";
import type { DocVersion } from "../types/manage-docs.types";

export async function createVersion(productId: string, version: Omit<DocVersion, 'id' | 'createdAt'>): Promise<DocVersion> {
  throw new Error('Version creation is handled by the article save API');
}

export async function listVersions(productId: string, articleId: string): Promise<DocVersion[]> {
  return await apiClient.get(`/knowledge/articles/${articleId}/versions?status=all`);
}

export async function getVersion(productId: string, articleId: string, versionId: string): Promise<DocVersion | null> {
  return await apiClient.get(`/knowledge/articles/${articleId}/version/${versionId}?status=all`);
}
