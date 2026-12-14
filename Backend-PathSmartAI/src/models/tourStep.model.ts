export interface TourStep {
  id: string;
  tour_id: string;
  title: string;
  description: string | null;
  step_order: number;
  created_at: string;
}

export interface CreateTourStepDTO {
  title: string;
  description?: string | null;
  step_order: number;
}

export interface UpdateTourStepDTO {
  title?: string;
  description?: string | null;
  step_order?: number;
}
