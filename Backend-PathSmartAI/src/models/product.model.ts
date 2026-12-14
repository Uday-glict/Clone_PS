export interface Product {
  id: string;
  user_id: string;
  product_unique_id: string;
  product_name: string;
  product_description: string | null;
  status: string;
  environment: string;
  target_url: string | null;
  is_active: boolean;
  created_date: string;
  modified_date: string | null;
}

export interface CreateProductSPDTO {
  user_id: string;
  product_name: string;
  product_description: string;
  environment: string;
  target_url: string;
}

export interface UpdateProductSPDTO {
  product_name: string;
  product_description: string;
  environment: string;
  target_url: string;
  status: string;
  modified_by: string;
  reason: string;
}
