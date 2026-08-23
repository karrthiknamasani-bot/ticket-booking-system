import { pool } from '../db/pool.js';
import { ShowPricing, PricingRowDTO, ShowPricingDetailResponse } from '../types/pricing.js';

export class PricingRepository {
    async upsertPricingMatrix(
        eventId: string, 
        showId: string, 
        organiserId: string, 
        categoryPricing: PricingRowDTO[], 
        rowPricing: PricingRowDTO[] = []
    ): Promise<ShowPricing[]> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            
            // 1. Validate Show Ownership and extract venue_id
            const showRes = await client.query(`
                SELECT s.id, s.venue_id 
                FROM Shows s
                JOIN Events e ON s.event_id = e.id
                WHERE s.id = $1 AND e.id = $2 AND e.organiser_id = $3
            `, [showId, eventId, organiserId]);
            
            if (showRes.rowCount === 0) {
                throw new Error('NOT_FOUND: Show not found or unauthorized');
            }
            
            const venueId = showRes.rows[0].venue_id;

            // 2. Validate input and ensure prices are not negative
            for (const row of categoryPricing) {
                if (row.price_minor < 0) {
                    throw new Error('VALIDATION_FAILED: Price cannot be negative');
                }
            }
            for (const row of rowPricing) {
                if (row.price_minor < 0) {
                    throw new Error('VALIDATION_FAILED: Row price cannot be negative');
                }
            }

            // 3. Upsert Category-level Pricing Matrix (row_label IS NULL)
            for (const row of categoryPricing) {
                await client.query(`
                    INSERT INTO ShowPricing (show_id, category_id, venue_id, row_label, price_minor)
                    VALUES ($1, $2, $3, NULL, $4)
                    ON CONFLICT (show_id, category_id, COALESCE(row_label, '')) 
                    DO UPDATE SET price_minor = EXCLUDED.price_minor, updated_at = NOW()
                `, [showId, row.category_id, venueId, row.price_minor]);
            }

            // 4. Upsert Row-level Pricing (row_label IS NOT NULL)
            for (const row of rowPricing) {
                if (!row.row_label) continue;
                await client.query(`
                    INSERT INTO ShowPricing (show_id, category_id, venue_id, row_label, price_minor)
                    VALUES ($1, $2, $3, $4, $5)
                    ON CONFLICT (show_id, category_id, COALESCE(row_label, '')) 
                    DO UPDATE SET price_minor = EXCLUDED.price_minor, updated_at = NOW()
                `, [showId, row.category_id, venueId, row.row_label, row.price_minor]);
            }

            await client.query('COMMIT');
            
            return this.getPricingMatrix(eventId, showId, organiserId);
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async getPricingMatrix(eventId: string, showId: string, organiserId: string): Promise<ShowPricing[]> {
        const showRes = await pool.query(`
            SELECT s.id, s.venue_id 
            FROM Shows s
            JOIN Events e ON s.event_id = e.id
            WHERE s.id = $1 AND e.id = $2 AND e.organiser_id = $3
        `, [showId, eventId, organiserId]);

        if (showRes.rowCount === 0) {
            throw new Error('NOT_FOUND: Show not found or unauthorized');
        }

        const res = await pool.query(`
            SELECT sp.* 
            FROM ShowPricing sp
            JOIN Shows s ON sp.show_id = s.id
            JOIN Events e ON s.event_id = e.id
            WHERE sp.show_id = $1 AND e.id = $2 AND e.organiser_id = $3
            ORDER BY sp.row_label NULLS FIRST, sp.created_at ASC
        `, [showId, eventId, organiserId]);
        
        return res.rows;
    }

    async getPricingDetails(eventId: string, showId: string, organiserId: string): Promise<ShowPricingDetailResponse> {
        const showRes = await pool.query(`
            SELECT s.id, s.venue_id 
            FROM Shows s
            JOIN Events e ON s.event_id = e.id
            WHERE s.id = $1 AND e.id = $2 AND e.organiser_id = $3
        `, [showId, eventId, organiserId]);

        if (showRes.rowCount === 0) {
            throw new Error('NOT_FOUND: Show not found or unauthorized');
        }

        const venueId = showRes.rows[0].venue_id;

        // Query all venue rows and categories
        const rowsRes = await pool.query(`
            SELECT 
                vs.row as row_label, 
                vs.category_id, 
                sc.name as category_name,
                COUNT(vs.id)::int as seat_count
            FROM VenueSeats vs
            JOIN SeatCategories sc ON vs.category_id = sc.id
            WHERE vs.venue_id = $1
            GROUP BY vs.row, vs.category_id, sc.name
            ORDER BY vs.row ASC
        `, [venueId]);

        // Query existing pricing
        const pricingRes = await pool.query(`
            SELECT sp.*, sc.name as category_name
            FROM ShowPricing sp
            JOIN SeatCategories sc ON sp.category_id = sc.id
            WHERE sp.show_id = $1
            ORDER BY sp.row_label NULLS FIRST, sp.created_at ASC
        `, [showId]);

        const catPricing = pricingRes.rows.filter(p => !p.row_label);
        const rowPricing = pricingRes.rows.filter(p => Boolean(p.row_label));

        return {
            show_id: showId,
            venue_id: venueId,
            pricing: catPricing,
            row_pricing: rowPricing,
            venue_rows: rowsRes.rows
        };
    }
}
