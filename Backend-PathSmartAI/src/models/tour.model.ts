export interface Tour {
  id: string;
  title: string;
  description: string | null;
  price: number;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
}

export interface CreateTourDTO {
  title: string;
  description?: string | null;
  price: number;
  start_date?: string | null;
  end_date?: string | null;
}

export interface UpdateTourDTO {
  title?: string;
  description?: string | null;
  price?: number;
  start_date?: string | null;
  end_date?: string | null;
}
