import { apiClient } from "@/services/apiClient";
import type { DocCategory } from "../types/manage-docs.types";

/**
 * Service for Category-related API calls using the centralized apiClient
 */

export async function listCategories(productId: string): Promise<DocCategory[]> {
  // Requirement: GET /knowledge/categories/root/:productId
  // This might return all categories or just root.
  // If we need a flat list of all categories for dropdowns, we might need a different API.
  // For now, using the root nodes API as a baseline.
  return await apiClient.get(`/knowledge/categories/root/${productId}`);
}

export async function createCategory(productId: string, input: any): Promise<DocCategory> {
  const userId = localStorage.getItem("auth_user_id") || "test_user_id";
  
  const payload = {
    userId,
    productId,
    categoryName: input.name || input.categoryName,
    parentId: input.parentId || null,
    categoryType: input.type || input.categoryType || "folder",
    createdBy: userId,
  };

  return await apiClient.post('/knowledge/categories', payload);
}

export async function updateCategory(productId: string, id: string, input: Partial<DocCategory>): Promise<DocCategory> {
  return await apiClient.put(`/knowledge/categories/${id}`, input);
}

export async function deleteCategory(productId: string, id: string): Promise<void> {
  await apiClient.delete(`/knowledge/categories/${id}`);
}

export function buildCategoryTree<T extends DocCategory>(categories: T[]) {
  const byParent = new Map<string | null, T[]>();
  categories.forEach(c => {
    const list = byParent.get(c.parentId) || [];
    list.push(c);
    byParent.set(c.parentId, list);
  });

  const build = (parentId: string | null): (T & { children: any[] })[] => {
    const list = (byParent.get(parentId) || []).sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0));
    return list.map(n => ({
      ...n,
      children: build(n.id)
    }));
  };

  return build(null);
}

export function getCategoryPath(categories: DocCategory[], categoryId: string): DocCategory[] {
  const path: DocCategory[] = [];
  let currentId: string | null = categoryId;

  while (currentId) {
    const category = categories.find(c => c.id === currentId);
    if (!category) break;
    path.unshift(category);
    currentId = category.parentId;
    
    if (path.length > 50) break; 
  }

  return path;
}
