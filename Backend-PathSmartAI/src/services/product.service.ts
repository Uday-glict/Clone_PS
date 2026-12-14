import { createProductSP, getProductByIdSP, listProductsByUserSP, updateProductSP, softDeleteProductSP } from "../repositories";

export async function createProductService(data: {
  user_id: string;
  product_name: string;
  product_description: string;
  environment: string;
  target_url: string;
}) {
  const result = await createProductSP(data);
  return result;
}

export async function getProductByIdService(product_id: string) {
  const result = await getProductByIdSP(product_id);
  return result;
}

export async function listProductsService(user_id: string) {
  return await listProductsByUserSP(user_id);
}


export async function updateProductService(
  product_id: string,
  data: {
    product_name: string;
    product_description: string;
    environment: string;
    target_url: string;
    status: string;
    modified_by: string;
    reason: string;
  }
) {
  return await updateProductSP(product_id, data);
}

export async function deleteProductService(
  id: string,
  data: { user_id: string; reason: string }
) {
  return await softDeleteProductSP(id, data.user_id, data.reason);
}
