export interface ShowPricing {
    id: string;
    show_id: string;
    category_id: string;
    venue_id: string;
    row_label?: string | null;
    price_minor: number;
    created_at: Date;
    updated_at: Date;
}

export interface PricingRowDTO {
    category_id: string;
    row_label?: string | null;
    price_minor: number;
}

export interface UpsertPricingRequestDTO {
    pricing: PricingRowDTO[];
    row_pricing?: PricingRowDTO[];
}

export interface ShowPricingDetailResponse {
    show_id: string;
    venue_id: string;
    pricing: Array<ShowPricing & { category_name?: string }>;
    row_pricing: Array<ShowPricing & { category_name?: string }>;
    venue_rows: Array<{
        row_label: string;
        category_id: string;
        category_name: string;
        seat_count: number;
    }>;
}
