import { pool } from '../db/pool.js';
import { Event, UpdateEventRequestDTO, OrganiserEventWithStats, OrganiserDashboardMetrics } from '../types/event.js';

export class EventRepository {
    async create(title: string, type: string, organiserId: string, description?: string, posterUrl?: string): Promise<Event> {
        const res = await pool.query(
            `INSERT INTO Events (title, type, organiser_id, description, poster_url) 
             VALUES ($1, $2, $3, $4, $5) 
             RETURNING *`,
            [title, type, organiserId, description || null, posterUrl || null]
        );
        return res.rows[0];
    }
    
    async getById(id: string, organiserId: string): Promise<Event | null> {
        const res = await pool.query(
            `SELECT * FROM Events WHERE id = $1 AND organiser_id = $2`,
            [id, organiserId]
        );
        return res.rows[0] || null;
    }
    
    async listByOrganiser(organiserId: string): Promise<Event[]> {
        const res = await pool.query(
            `SELECT * FROM Events WHERE organiser_id = $1 ORDER BY created_at DESC`,
            [organiserId]
        );
        return res.rows;
    }

    async listByOrganiserWithStats(organiserId: string, statusFilter?: string): Promise<OrganiserEventWithStats[]> {
        let whereClause = `WHERE e.organiser_id = $1`;
        const params: any[] = [organiserId];

        if (statusFilter && statusFilter !== 'ALL') {
            if (statusFilter === 'ACTIVE') {
                whereClause += ` AND e.status IN ('DRAFT', 'PUBLISHED')`;
            } else if (statusFilter === 'ARCHIVED') {
                whereClause += ` AND e.status = 'ARCHIVED'`;
            } else if (statusFilter === 'DRAFT' || statusFilter === 'PUBLISHED') {
                params.push(statusFilter);
                whereClause += ` AND e.status = $${params.length}`;
            }
        }

        const res = await pool.query(`
            SELECT 
                e.*,
                COUNT(DISTINCT s.id)::int as show_count,
                MIN(CASE WHEN s.start_time > NOW() AND (s.status = 'SCHEDULED' OR s.status IS NULL) THEN s.start_time END) as upcoming_show_time,
                COUNT(DISTINCT b.id)::int as booking_count,
                COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN bi.price_at_booking_minor ELSE 0 END), 0)::bigint as revenue_minor,
                (
                    SELECT v.name 
                    FROM Shows s2 
                    JOIN Venues v ON s2.venue_id = v.id 
                    WHERE s2.event_id = e.id 
                    ORDER BY s2.start_time ASC 
                    LIMIT 1
                ) as venue_name
            FROM Events e
            LEFT JOIN Shows s ON e.id = s.event_id
            LEFT JOIN Bookings b ON s.id = b.show_id
            LEFT JOIN BookingItems bi ON b.id = bi.booking_id
            ${whereClause}
            GROUP BY e.id
            ORDER BY e.created_at DESC
        `, params);

        return res.rows.map(r => ({
            ...r,
            show_count: Number(r.show_count || 0),
            booking_count: Number(r.booking_count || 0),
            revenue_minor: Number(r.revenue_minor || 0)
        }));
    }

    async getOrganiserDashboardMetrics(organiserId: string): Promise<OrganiserDashboardMetrics> {
        const eventsRes = await pool.query(`
            SELECT 
                COUNT(*)::int as total_events,
                COUNT(CASE WHEN status = 'PUBLISHED' THEN 1 END)::int as published_events
            FROM Events
            WHERE organiser_id = $1 AND status != 'ARCHIVED'
        `, [organiserId]);

        const showsRes = await pool.query(`
            SELECT COUNT(s.id)::int as upcoming_shows
            FROM Shows s
            JOIN Events e ON s.event_id = e.id
            WHERE e.organiser_id = $1 AND s.start_time > NOW() AND (s.status = 'SCHEDULED' OR s.status IS NULL)
        `, [organiserId]);

        const bookingRes = await pool.query(`
            SELECT 
                COUNT(DISTINCT b.id)::int as total_bookings,
                COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN bi.price_at_booking_minor ELSE 0 END), 0)::bigint as total_revenue_minor
            FROM Events e
            JOIN Shows s ON e.id = s.event_id
            JOIN Bookings b ON s.id = b.show_id
            LEFT JOIN BookingItems bi ON b.id = bi.booking_id
            WHERE e.organiser_id = $1
        `, [organiserId]);

        return {
            total_events: Number(eventsRes.rows[0]?.total_events || 0),
            published_events: Number(eventsRes.rows[0]?.published_events || 0),
            upcoming_shows: Number(showsRes.rows[0]?.upcoming_shows || 0),
            total_bookings: Number(bookingRes.rows[0]?.total_bookings || 0),
            total_revenue_minor: Number(bookingRes.rows[0]?.total_revenue_minor || 0)
        };
    }
    
    async update(id: string, organiserId: string, updates: UpdateEventRequestDTO): Promise<Event | null> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            
            const eventRes = await client.query(
                `SELECT * FROM Events WHERE id = $1 AND organiser_id = $2 FOR UPDATE`,
                [id, organiserId]
            );
            if (eventRes.rowCount === 0) {
                await client.query('ROLLBACK');
                return null;
            }
            
            const currentEvent = eventRes.rows[0];

            if (currentEvent.status === 'ARCHIVED' && updates.status !== 'DRAFT' && updates.status !== 'PUBLISHED') {
                throw new Error('CONFLICT: Cannot edit an archived event');
            }
            
            // Validation for publishing
            if (updates.status === 'PUBLISHED' && currentEvent.status !== 'PUBLISHED') {
                const showsRes = await client.query(`SELECT id, venue_id FROM Shows WHERE event_id = $1 AND (status = 'SCHEDULED' OR status IS NULL)`, [id]);
                if (showsRes.rowCount === 0) {
                    throw new Error('VALIDATION_FAILED: Cannot publish event without associated shows');
                }
                
                for (const show of showsRes.rows) {
                    const pricingCheck = await client.query(`
                        SELECT sc.id FROM SeatCategories sc
                        LEFT JOIN ShowPricing sp ON sp.category_id = sc.id AND sp.show_id = $1
                        WHERE sc.venue_id = $2 AND sp.id IS NULL
                    `, [show.id, show.venue_id]);
                    
                    if (pricingCheck.rowCount && pricingCheck.rowCount > 0) {
                        throw new Error('VALIDATION_FAILED: All seat categories for associated shows must have complete pricing');
                    }
                }
            }
            
            // Apply updates
            const setClauses: string[] = [];
            const values: any[] = [id, organiserId];
            let idx = 3;
            
            if (updates.title !== undefined) {
                setClauses.push(`title = $${idx++}`);
                values.push(updates.title);
            }
            if (updates.type !== undefined) {
                setClauses.push(`type = $${idx++}`);
                values.push(updates.type);
            }
            if (updates.description !== undefined) {
                setClauses.push(`description = $${idx++}`);
                values.push(updates.description);
            }
            if (updates.poster_url !== undefined) {
                setClauses.push(`poster_url = $${idx++}`);
                values.push(updates.poster_url);
            }
            if (updates.status !== undefined) {
                setClauses.push(`status = $${idx++}`);
                values.push(updates.status);
            }
            
            if (setClauses.length === 0) {
                await client.query('ROLLBACK');
                return currentEvent;
            }
            
            setClauses.push(`updated_at = NOW()`);
            
            const query = `
                UPDATE Events 
                SET ${setClauses.join(', ')} 
                WHERE id = $1 AND organiser_id = $2 
                RETURNING *
            `;
            const updateRes = await client.query(query, values);
            await client.query('COMMIT');
            return updateRes.rows[0];
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async archiveEvent(id: string, organiserId: string): Promise<Event> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const eventRes = await client.query(
                `SELECT * FROM Events WHERE id = $1 FOR UPDATE`,
                [id]
            );

            if (eventRes.rowCount === 0) {
                throw new Error('NOT_FOUND: Event not found');
            }

            if (eventRes.rows[0].organiser_id !== organiserId) {
                throw new Error('FORBIDDEN: You do not own this event');
            }

            const updateRes = await client.query(`
                UPDATE Events 
                SET status = 'ARCHIVED', updated_at = NOW() 
                WHERE id = $1 
                RETURNING *
            `, [id]);

            await client.query('COMMIT');
            return updateRes.rows[0];
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async deleteEvent(id: string, organiserId: string): Promise<boolean> {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Verify existence and ownership
            const eventRes = await client.query(
                `SELECT * FROM Events WHERE id = $1 FOR UPDATE`,
                [id]
            );

            if (eventRes.rowCount === 0) {
                throw new Error('NOT_FOUND: Event not found');
            }

            if (eventRes.rows[0].organiser_id !== organiserId) {
                throw new Error('FORBIDDEN: You do not own this event');
            }

            // 2. Check for ANY bookings on any show of this event
            const bookingsCheck = await client.query(`
                SELECT b.id 
                FROM Bookings b
                JOIN Shows s ON b.show_id = s.id
                WHERE s.event_id = $1
                LIMIT 1
            `, [id]);

            if (bookingsCheck.rowCount && bookingsCheck.rowCount > 0) {
                throw new Error('CONFLICT: Cannot delete event with existing customer bookings. Archive the event instead to preserve transaction history.');
            }

            // 3. Check for active holds on any show of this event
            const holdsCheck = await client.query(`
                SELECT h.id 
                FROM Holds h
                JOIN Shows s ON h.show_id = s.id
                WHERE s.event_id = $1 AND h.status = 'ACTIVE' AND h.expires_at > NOW()
                LIMIT 1
            `, [id]);

            if (holdsCheck.rowCount && holdsCheck.rowCount > 0) {
                throw new Error('CONFLICT: Cannot delete event with active customer holds in progress.');
            }

            // 4. Safely clean up unused child records of shows of this event
            const showsRes = await client.query(`SELECT id FROM Shows WHERE event_id = $1`, [id]);
            const showIds = showsRes.rows.map(r => r.id);

            if (showIds.length > 0) {
                await client.query(`DELETE FROM WaitlistOffers WHERE waitlist_id IN (SELECT id FROM Waitlists WHERE show_id = ANY($1::uuid[]))`, [showIds]);
                await client.query(`DELETE FROM Waitlists WHERE show_id = ANY($1::uuid[])`, [showIds]);
                await client.query(`DELETE FROM HoldSeats WHERE hold_id IN (SELECT id FROM Holds WHERE show_id = ANY($1::uuid[]))`, [showIds]);
                await client.query(`DELETE FROM Holds WHERE show_id = ANY($1::uuid[])`, [showIds]);
                await client.query(`DELETE FROM ShowPricing WHERE show_id = ANY($1::uuid[])`, [showIds]);
                await client.query(`DELETE FROM ShowSeats WHERE show_id = ANY($1::uuid[])`, [showIds]);
                await client.query(`DELETE FROM Shows WHERE id = ANY($1::uuid[])`, [showIds]);
            }

            // 5. Delete Event record
            await client.query(`DELETE FROM Events WHERE id = $1`, [id]);

            await client.query('COMMIT');
            return true;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
}

export const eventRepo = new EventRepository();
