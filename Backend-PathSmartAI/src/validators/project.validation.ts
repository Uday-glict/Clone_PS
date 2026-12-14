import { z } from "zod";

const uuid = (field: string) => z.string().uuid(`Invalid ${field}`);
const userId = z.string().uuid("Invalid userId");

/**
 * Workspace statuses are a managed vocabulary (tbl_workspace_statuses), so the
 * only local rule is the code shape; existence and activation are checked by the
 * stored procedures against the live status table.
 */
const workspaceStatusValue = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Invalid workspace status")
  .max(32, "Invalid workspace status")
  .regex(/^[a-z][a-z0-9_-]{1,31}$/, "Invalid workspace status");

export const projectIdParamSchema = z.object({
  projectId: uuid("projectId"),
});

export const workspaceIdOnlyParamSchema = z.object({
  workspaceId: uuid("workspaceId"),
});

export const projectLanguageParamSchema = z.object({
  projectId: uuid("projectId"),
  languageCode: z
    .string()
    .min(2, "Invalid languageCode")
    .max(20, "Invalid languageCode")
    .regex(/^[a-z]{2}(-[A-Za-z0-9]{2,8})*$/, "Invalid languageCode"),
});

export const listProjectsQuerySchema = z.object({
  organizationId: z.string().uuid("Invalid organizationId").optional(),
  userId: z.string().uuid("Invalid userId").optional(),
});

export const createProjectSchema = z.object({
  organizationId: uuid("organizationId"),
  projectName: z.string().trim().min(1, "Project name is required").max(120, "Project name is too long"),
  projectSlug: z
    .string()
    .trim()
    .max(120)
    .regex(/^[a-zA-Z0-9-]*$/, "Slug may only contain letters, numbers and hyphens")
    .optional()
    .nullable(),
  description: z.string().max(1000).optional().nullable(),
  productIds: z.array(z.string().uuid("Invalid productId")).min(1, "At least one product is required"),
  defaultLanguageCode: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[a-z]{2}(-[A-Za-z0-9]{2,8})*$/, "Invalid language code")
    .default("en"),
  defaultLanguageName: z.string().trim().max(80).optional(),
  branding: z.record(z.any()).optional(),
  readerSettings: z.record(z.any()).optional(),
  userId,
});

export const updateProjectSchema = z.object({
  projectName: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(1000).optional().nullable(),
  defaultLanguageCode: z.string().trim().min(2).max(20).optional(),
  branding: z.record(z.any()).optional(),
  readerSettings: z.record(z.any()).optional(),
  userId,
});

export const projectStatusSchema = z.object({
  status: z.enum(["active", "draft", "archived"]),
  userId,
});

export const createWorkspaceSchemaV2 = z
  .object({
    mode: z.enum(["scratch", "clone"]).default("scratch"),
    workspaceName: z.string().trim().min(1, "Workspace name is required").max(80, "Workspace name is too long"),
    workspaceSlug: z
      .string()
      .trim()
      .max(80)
      .regex(/^[a-zA-Z0-9-]*$/, "Slug may only contain letters, numbers and hyphens")
      .optional()
      .nullable(),
    description: z.string().max(1000).optional().nullable(),
    status: workspaceStatusValue.default("public"),
    defaultLanguageCode: z.string().trim().min(2).max(20).optional().nullable(),
    sourceWorkspaceId: z.string().uuid("Invalid sourceWorkspaceId").optional().nullable(),
    cloneMode: z.enum(["full", "selection"]).optional(),
    selectedCategoryIds: z.array(z.string().uuid("Invalid category id")).optional(),
    idempotencyKey: z.string().min(8).max(128).optional().nullable(),
    userId,
  })
  .refine((value) => value.mode !== "clone" || !!value.sourceWorkspaceId, {
    message: "sourceWorkspaceId is required when cloning",
    path: ["sourceWorkspaceId"],
  })
  .refine(
    (value) =>
      value.cloneMode !== "selection" ||
      (Array.isArray(value.selectedCategoryIds) && value.selectedCategoryIds.length > 0),
    { message: "Select at least one category to clone", path: ["selectedCategoryIds"] }
  );

export const updateWorkspaceSchemaV2 = z.object({
  workspaceName: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(1000).optional().nullable(),
  status: workspaceStatusValue.optional(),
});

export const workspaceStatusSchema = z.object({
  status: workspaceStatusValue,
  userId,
});

export const workspaceStatusDefinitionSchema = z.object({
  statusCode: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Status code is required")
    .max(32)
    .regex(/^[a-z][a-z0-9_-]{1,31}$/, "Use a code like staging or private-preview"),
  displayName: z.string().trim().min(1, "Display name is required").max(60),
  description: z.string().max(400).optional().nullable(),
  badgeColor: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z]{3,16}$/, "Invalid badge colour")
    .optional(),
  isReaderVisible: z.boolean().optional(),
  allowsMain: z.boolean().optional(),
  orderIndex: z.number().int().min(0).max(999).optional().nullable(),
  userId,
});

export const updateWorkspaceStatusDefinitionSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  description: z.string().max(400).optional().nullable(),
  badgeColor: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z]{3,16}$/, "Invalid badge colour")
    .optional(),
  isReaderVisible: z.boolean().optional().nullable(),
  allowsMain: z.boolean().optional().nullable(),
  isActive: z.boolean().optional().nullable(),
  orderIndex: z.number().int().min(0).max(999).optional().nullable(),
  userId,
});

export const workspaceStatusParamSchema = z.object({
  statusCode: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_-]{1,31}$/, "Invalid status code"),
});

export const projectWorkspaceStatusParamsSchema = z.object({
  projectId: z.string().uuid("Invalid projectId"),
  statusCode: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_-]{1,31}$/, "Invalid status code"),
});

export const workspaceMainSchema = z.object({
  userId,
});

export const projectDeleteSchema = z.object({
  userId,
});

export const reorderWorkspacesSchema = z.object({
  workspaceIds: z.array(z.string().uuid("Invalid workspace id")).min(1),
  userId,
});

export const createLanguageSchema = z.object({
  languageCode: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Language code is required")
    .max(20)
    .regex(/^[a-z]{2}(-[a-z0-9]{2,8})*$/, "Use a code like en, de or pt-BR"),
  languageName: z.string().trim().min(1, "Language name is required").max(80),
  isRtl: z.boolean().optional(),
  userId,
});

export const updateLanguageSchema = z.object({
  languageName: z.string().trim().min(1).max(80).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  isRtl: z.boolean().optional(),
  orderIndex: z.number().int().min(0).max(999).optional(),
});

export const defaultLanguageSchema = z.object({
  userId,
});
