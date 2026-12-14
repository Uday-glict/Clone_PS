/**
 * Normalizes different API response formats into a single data object.
 * 
 * Product API format: { status: true, message, data }
 * Knowledge Hub API format: { success: true, message, data }
 */
export function normalizeResponse(response: any) {
  if (!response) return null;

  // Check for Knowledge Hub API format (success: true)
  if (Object.prototype.hasOwnProperty.call(response, 'success')) {
    if (response.success) {
      return attachMessage(response.data, response.message);
    }
    throw new Error(response.message || 'API request failed');
  }

  // Check for Product API format (status: true)
  if (Object.prototype.hasOwnProperty.call(response, 'status')) {
    if (response.status) {
      return attachMessage(response.data, response.message);
    }
    throw new Error(response.message || 'API request failed');
  }

  // Fallback: return as is if it doesn't match expected patterns but has data
  return response.data || response;
}

function attachMessage<T>(data: T, message?: string): T {
  if (data && typeof data === 'object' && message) {
    Object.defineProperty(data, 'message', { value: message, enumerable: false, configurable: true });
  }
  return data;
}
