import { AxiosError } from 'axios';
import { toast } from 'sonner';

/**
 * Backend error codes → user-friendly messages.
 * Stored procedures raise duplicate-name errors with these codes.
 */
const FRIENDLY_MESSAGES: Record<string, string> = {
  DRIVE_NAME_EXISTS: 'A drive with this name already exists. Use a unique name.',
  FOLDER_NAME_EXISTS: 'A folder with this name already exists in this location. Use a unique name.',
};

/**
 * Centralized error handler for API requests
 * Handle:
 * - network error → "Network error"
 * - timeout → "Request timed out"
 * - API error → response.message (mapped to friendly text when it's a known code)
 * - fallback → "Something went wrong"
 */
export function handleApiError(error: any, showToast: boolean = true): string {
  let errorMessage = 'Something went wrong';

  if (error?.isAxiosError) {
    const axiosError = error as AxiosError<any>;
    if (!axiosError.response) {
      errorMessage = axiosError.code === 'ECONNABORTED'
        ? 'Request timed out. Please try again.'
        : 'Network error';
    } else {
      // Knowledge Hub API uses 'message', Product API might use it too
      errorMessage = axiosError.response.data?.message || axiosError.message || 'Something went wrong';
    }
  } else if (error instanceof Error) {
    errorMessage = error.message;
  }

  if (FRIENDLY_MESSAGES[errorMessage]) {
    errorMessage = FRIENDLY_MESSAGES[errorMessage];
  }

  if (showToast) {
    toast.error(errorMessage);
  }

  return errorMessage;
}
