import { z } from 'zod';

/**
 * Validation Schemas for Knowledge Hub
 */

export const categorySchema = z.object({
  categoryName: z.string().min(1, 'Category name is required'),
  productId: z.string().min(1, 'Product ID is required'),
  userId: z.string().optional(),
  parentId: z.string().nullable().optional(),
  categoryType: z.string().optional(),
  createdBy: z.string().optional(),
});

export const articleSchema = z.object({
  articleName: z.string().min(1, 'Article name is required'),
  categoryId: z.string().min(1, 'Category ID is required'),
  content: z.string().min(1, 'Content is required'),
  userId: z.string().optional(),
  productId: z.string().optional(),
  parentId: z.string().nullable().optional(),
  contentType: z.enum(['html', 'markdown', 'text']).default('html'),
  createdBy: z.string().optional(),
});

export const uuidSchema = z
  .string()
  .uuid('Invalid UUID format')
  .or(z.string().regex(/^[a-f0-9]{24}$/, 'Invalid ID format'));

export const pdfDocxFileSchema = z
  .instanceof(File)
  .refine(
    (file) =>
      ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.type),
    'File must be PDF or DOCX'
  )
  .refine((file) => file.size <= 20 * 1024 * 1024, 'File is too large (max 20MB)');

export const attachmentFileSchema = z
  .instanceof(File)
  .refine(
    (file) =>
      [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/gif',
        'image/webp',
        'video/mp4',
        'video/webm',
        'application/zip',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ].includes(file.type),
    'Unsupported file type'
  )
  .refine((file) => file.size <= 100 * 1024 * 1024, 'File is too large (max 100MB)');

export function validatePdfDocxFile(file: File): { valid: boolean; error?: string } {
  try {
    pdfDocxFileSchema.parse(file);
    return { valid: true };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { valid: false, error: error.errors[0]?.message };
    }
    return { valid: false, error: 'File validation failed' };
  }
}

export function validateAttachmentFiles(files: File[]): { valid: boolean; error?: string } {
  try {
    files.forEach((f) => attachmentFileSchema.parse(f));
    return { valid: true };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { valid: false, error: error.errors[0]?.message };
    }
    return { valid: false, error: 'Attachment validation failed' };
  }
}

export type CategoryFormData = z.infer<typeof categorySchema>;
export type ArticleFormData = z.infer<typeof articleSchema>;
