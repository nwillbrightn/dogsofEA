import type { AccountType, UserContacts } from "./auth";

export type EastAfricanCurrency = "KES" | "UGX" | "TZS" | "RWF" | "BIF";

export const EAST_AFRICAN_CURRENCIES: ReadonlyArray<{
  code: EastAfricanCurrency;
  name: string;
  country: string;
}> = [
  { code: "KES", name: "Kenyan Shilling", country: "Kenya" },
  { code: "UGX", name: "Ugandan Shilling", country: "Uganda" },
  { code: "TZS", name: "Tanzanian Shilling", country: "Tanzania" },
  { code: "RWF", name: "Rwandan Franc", country: "Rwanda" },
  { code: "BIF", name: "Burundian Franc", country: "Burundi" },
];

export interface DogOwnerSummary {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  location?: string | null;
  account_type?: AccountType;
  kennel_name?: string | null;
  contacts?: UserContacts;
}

export interface DogPhoto {
  id: string;
  dog_id: string;
  original_filename: string;
  mime_type: string;
  width: number | null;
  height: number | null;
  original_size_bytes: number;
  compressed_size_bytes: number;
  is_primary: boolean;
  sort_order: number;
  compressed_url: string;
  original_url: string;
  created_at: string | null;
}

export interface DogDetail {
  id: string;
  owner_id: string;
  name: string | null;
  dob: string; // YYYY-MM
  description: string | null;
  vaccines: string[];
  meta_data: Record<string, unknown>;
  photos: DogPhoto[];
  created_at: string | null;
  updated_at: string | null;
  owner?: DogOwnerSummary;
}

export interface CreateDogPayload {
  name: string | null;
  dob: string;
  description: string | null;
  vaccines: string[];
  meta_data: Record<string, unknown>;
}

export type UpdateDogPayload = Partial<CreateDogPayload>;

export type DogSortOption =
  | "newest"
  | "oldest"
  | "dob_desc"
  | "dob_asc"
  | "name_asc";

export interface DogSearchParams {
  q?: string;
  vaccine?: string;
  breed?: string;
  location?: string;
  dob?: string;
  dob_from?: string;
  dob_to?: string;
  unnamed?: boolean;
  for_sale?: boolean;
  currency?: EastAfricanCurrency | "";
  account_type?: AccountType | "";
  mine?: boolean;
  sort?: DogSortOption;
  page?: number;
  per_page?: number;
}

export interface DogPagination {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}

export interface DogSearchResponseData {
  dogs: DogDetail[];
  pagination: DogPagination;
  filters: Record<string, unknown>;
}
