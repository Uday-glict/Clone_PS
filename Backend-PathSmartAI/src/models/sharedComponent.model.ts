export type SharedComponentType =
  | "template"
  | "snippet"
  | "variable"
  | "glossary"
  | "custom-page"
  | "custom-component";

export type SharedComponentStatus = "draft" | "published" | "archived";

export interface SharedComponentRef {
  type: SharedComponentType;
  slug: string;
}

export interface SharedComponent {
  component_id: string;
  product_id: string;
  type: SharedComponentType;
  name: string;
  slug: string;
  category: string;
  language: string;
  editor_mode: "basic" | "advanced";
  content_source: "manual" | "upload";
  content_text: string | null;
  content_html: string | null;
  term: string | null;
  definition: string | null;
  value_text: string | null;
  props_schema: Record<string, unknown>;
  refs: SharedComponentRef[];
  file_url: string | null;
  storage_path: string | null;
  mime_type: string | null;
  status: SharedComponentStatus;
  version: number;
  usage_count: number;
  tags: string[];
  visibility: string;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SharedComponentVersion {
  version_id: string;
  component_id: string;
  version_number: number;
  content_text: string | null;
  content_html: string | null;
  props_schema: Record<string, unknown> | null;
  refs: SharedComponentRef[] | null;
  value_text: string | null;
  status: string;
  created_by: string;
  created_at: string;
}

export interface SharedComponentUsage {
  usage_id: string;
  component_id: string;
  article_id: string;
  inserted_by: string | null;
  inserted_at: string;
}
