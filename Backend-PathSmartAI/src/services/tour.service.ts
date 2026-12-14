import { createTourSP, getTourByIdSP, listToursByUserSP, updateTourSP, deleteTourSP,getTourByproductIdSP } from "../repositories";

export async function createTourService(data: {
  product_id: string;
  user_id: string;
  tour_name: string;
  tour_goal?: string | null;
}) {
  return await createTourSP(data);
}

export async function getTourByIdService(tour_id: string) {
  return await getTourByIdSP(tour_id);
}

export async function getTourByProductIdService(tour_id: string) {
  return await getTourByproductIdSP(tour_id);
}

export async function listToursService(user_id: string) {

  console.log(user_id,"service");
  return await listToursByUserSP(user_id);
}

export async function updateTourService(
  tour_id: string,
  data: {
    tour_name?: string;
    tour_goal?: string | null;
    status?: string;
    is_active?: boolean;
    modified_by: string;
  }
) {
  return await updateTourSP(tour_id, data);
}

export async function deleteTourService(id: string, modified_by: string) {
  return await deleteTourSP(id, modified_by);
}
