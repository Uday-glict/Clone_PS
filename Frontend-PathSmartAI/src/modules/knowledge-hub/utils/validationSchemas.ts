import { z } from 'zod';

/**
 * Enhanced Validation Schemas - Production-Grade
 * Comprehensive validation for all article operations
 */

// ============================================================================
// ARTICLE CREATION SCHEMA
// ============================================================================

export const articleNameSchema = z
  .string()
  .min(1, 'Article name is required')
  .max(255, 'Article name must be less than 255 characters')
  .trim();

export const articleTitleSchema = z
  .string()
  .min(1, 'Title is required')
  .max(500, 'Title must be less than 500 characters')
  .trim();

export const articleSummarySchema = z
  .string()
  .max(1000, 'Summary must be less than 1000 characters')
  .trim()
  .optional();

export const uuidSchema = z
  .string()
  .uuid('Invalid UUID format')
  .or(z.string().regex(/^[a-f0-9]{24}$/, 'Invalid ID format')); // MongoDB ObjectId

export const createArticleSchema = z.object({
  userId: uuidSchema.or(z.string().min(1)),
  productId: uuidSchema.or(z.string().min(1)),
  categoryId: uuidSchema.or(z.string().min(1)),
  parentId: uuidSchema.or(z.string().min(1)).nullable().optional(),
  articleName: articleNameSchema,
  createdBy: z.string().min(1, 'Creator ID is required'),
});

export type CreateArticleInput = z.infer<typeof createArticleSchema>;

// ============================================================================
// ARTICLE CONTENT SCHEMA
// ============================================================================

export const contentTypeSchema = z.enum(['html', 'markdown', 'text']);

export const htmlContentSchema = z
  .string()
  .min(1, 'Content is required')
  .max(1000000, 'Content is too large (max 1MB)');

export const saveArticleContentSchema = z.object({
  articleId: uuidSchema.or(z.string().min(1)),
  userId: uuidSchema.or(z.string().min(1)),
  productId: uuidSchema.or(z.string().min(1)),
  articleName: articleNameSchema,
  contentType: contentTypeSchema,
  content: htmlContentSchema,
  file: z.instanceof(File).optional(),
  attachments: z.array(z.instanceof(File)).optional(),
});

export type SaveArticleContentInput = z.infer<typeof saveArticleContentSchema>;

// ============================================================================
// ARTICLE METADATA SCHEMA
// ============================================================================

// Article statuses are workspace-defined data, so any non-empty code is valid.
export const articleStatusSchema = z.string().min(1);

export const updateArticleMetadataSchema = z.object({
  title: articleTitleSchema.optional(),
  summary: articleSummarySchema.optional(),
  status: articleStatusSchema.optional(),
  isVisible: z.boolean().optional(),
});

export type UpdateArticleMetadataInput = z.infer<typeof updateArticleMetadataSchema>;

// ============================================================================
// CATEGORY SCHEMA
// ============================================================================

export const categoryNameSchema = z
  .string()
  .min(1, 'Category name is required')
  .max(255, 'Category name must be less than 255 characters')
  .trim();

export const createCategorySchema = z.object({
  userId: uuidSchema.or(z.string().min(1)),
  productId: uuidSchema.or(z.string().min(1)),
  categoryName: categoryNameSchema,
  parentId: uuidSchema.or(z.string().min(1)).nullable().optional(),
  categoryType: z.string().optional(),
  createdBy: z.string().min(1),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

// ============================================================================
// VERSION SCHEMA
// ============================================================================

export const versionSchema = z.object({
  articleId: uuidSchema.or(z.string().min(1)),
  versionNumber: z.number().positive('Version number must be positive'),
  contentSnapshot: htmlContentSchema,
  titleSnapshot: articleTitleSchema,
  summarySnapshot: articleSummarySchema,
  changeSummary: z.string().max(500, 'Change summary must be less than 500 characters'),
  author: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    role: z.enum(['admin', 'editor', 'reviewer', 'viewer']),
  }),
});

export type VersionInput = z.infer<typeof versionSchema>;

// ============================================================================
// FILE UPLOAD SCHEMA
// ============================================================================

export const fileSchema = z
  .instanceof(File)
  .refine((file) => file.size > 0, 'File is empty')
  .refine(
    (file) => file.size <= 100 * 1024 * 1024,
    'File is too large (max 100MB)'
  );

export const pdfDocxFileSchema = z
  .instanceof(File)
  .refine((file) => file.size > 0, 'Selected file is empty')
  .refine(
    (file) =>
      ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.type),
    'Only PDF and DOCX files are allowed'
  )
  .refine(
    // 25 MB - must stay in sync with importUpload.limits.fileSize on the
    // backend (routes/knowledge.routes.ts).
    (file) => file.size <= 25 * 1024 * 1024,
    'Maximum file size is 25MB'
  );

export const imageFileSchema = z
  .instanceof(File)
  .refine(
    (file) => ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type),
    'File must be JPEG, PNG, GIF, or WebP'
  )
  .refine(
    (file) => file.size <= 5 * 1024 * 1024,
    'Image is too large (max 5MB)'
  );

export const videoFileSchema = z
  .instanceof(File)
  .refine(
    (file) => ['video/mp4', 'video/webm'].includes(file.type),
    'File must be MP4 or WebM'
  )
  .refine(
    (file) => file.size <= 50 * 1024 * 1024,
    'Video is too large (max 50MB)'
  );

export const attachmentFileSchema = z
  .instanceof(File)
  .refine(
    (file) =>
      [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'video/mp4',
        'application/zip',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ].includes(file.type),
    'Unsupported file type'
  )
  .refine(
    (file) => file.size <= 100 * 1024 * 1024,
    'File is too large (max 100MB)'
  );

// ============================================================================
// SEARCH & FILTER SCHEMA
// ============================================================================

export const searchQuerySchema = z
  .string()
  .min(1, 'Search query is required')
  .max(500, 'Search query is too long')
  .trim();

export const searchArticlesSchema = z.object({
  productId: uuidSchema.or(z.string().min(1)),
  query: searchQuerySchema,
  limit: z.number().positive().max(100).default(20),
  offset: z.number().nonnegative().default(0),
});

export type SearchArticlesInput = z.infer<typeof searchArticlesSchema>;

// ============================================================================
// BULK OPERATIONS SCHEMA
// ============================================================================

export const bulkArticleIdsSchema = z
  .array(uuidSchema.or(z.string().min(1)))
  .min(1, 'At least one article ID is required')
  .max(100, 'Cannot process more than 100 articles at once');

export const bulkUpdateStatusSchema = z.object({
  articleIds: bulkArticleIdsSchema,
  status: articleStatusSchema,
});

export type BulkUpdateStatusInput = z.infer<typeof bulkUpdateStatusSchema>;

// ============================================================================
// VALIDATION HELPER FUNCTIONS
// ============================================================================

export interface ValidationError {
  field: string;
  message: string;
}

export function validateCreateArticle(data: unknown): { valid: boolean; errors?: ValidationError[] } {
  try {
    createArticleSchema.parse(data);
    return { valid: true };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        valid: false,
        errors: error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message,
        })),
      };
    }
    return { valid: false, errors: [{ field: 'unknown', message: 'Validation failed' }] };
  }
}

export function validateSaveContent(data: unknown): { valid: boolean; errors?: ValidationError[] } {
  try {
    saveArticleContentSchema.parse(data);
    return { valid: true };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        valid: false,
        errors: error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message,
        })),
      };
    }
    return { valid: false, errors: [{ field: 'unknown', message: 'Validation failed' }] };
  }
}

export function validateCreateCategory(data: unknown): { valid: boolean; errors?: ValidationError[] } {
  try {
    createCategorySchema.parse(data);
    return { valid: true };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        valid: false,
        errors: error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message,
        })),
      };
    }
    return { valid: false, errors: [{ field: 'unknown', message: 'Validation failed' }] };
  }
}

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

export function validateImageFile(file: File): { valid: boolean; error?: string } {
  try {
    imageFileSchema.parse(file);
    return { valid: true };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { valid: false, error: error.errors[0]?.message };
    }
    return { valid: false, error: 'File validation failed' };
  }
}

export function validateVideoFile(file: File): { valid: boolean; error?: string } {
  try {
    videoFileSchema.parse(file);
    return { valid: true };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { valid: false, error: error.errors[0]?.message };
    }
    return { valid: false, error: 'File validation failed' };
  }
}
