import { apiClient } from './apiClient';

/**
 * Service for Product-related API calls
 */
export const productService = {
  /**
   * Fetch list of products for a specific user
   * GET /products/lists/:userId
   */
  getUserProducts: async (userId: string) => {
    return await apiClient.get(`/products/lists/${userId}`);
  },
};
