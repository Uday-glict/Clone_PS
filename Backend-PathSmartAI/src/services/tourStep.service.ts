import { createTourStep, createTourStepsBulkSP, listStepsByTour, getTourStepById, updateTourStep, deleteTourStep, listStepsByTourAndUserSP ,updateTourStepsBulkSP} from "../repositories";

export async function createTourStepService(tourId: string, data: { title: string; description?: string | null; step_order: number }) {
  return createTourStep(tourId, data);
}

export async function createTourStepsBulkService(
  tourId: string,
  productId: string,
  userId: string,
  steps: any[]
) {
  console.log(tourId, productId, userId, steps,"service");
  return createTourStepsBulkSP(tourId, productId, userId, steps);
}


export async function updateTourStepsBulkService(
  tourId: string,
  productId: string,
  userId: string,
  steps: any[]
) {

  return updateTourStepsBulkSP(tourId, productId, userId, steps);
}
export async function listStepsByTourService(tourId: string) {
  return listStepsByTour(tourId);
}

export async function listStepsByTourAndUserService(
  tourId: string,
  userId: string
) {
  return listStepsByTourAndUserSP(tourId, userId);
}

export async function getTourStepByIdService(id: string, type?: string) {
  console.log(id,"service id");
  return getTourStepById(id,type);
}

export async function updateTourStepService(id: string, data: { title?: string; description?: string | null; step_order?: number }) {
  return updateTourStep(id, data);
}

export async function deleteTourStepService(id: string) {
  return deleteTourStep(id);
}
