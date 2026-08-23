import { pool } from '../db/pool.js';
import { 
    Venue, 
    VenueDetail, 
    SeatCategory, 
    VenueSeat, 
    AdminVenueListItem, 
    AdminDashboardMetrics,
    UpdateVenueDTO
} from '../types/venue.js';

export const listVenues = async (): Promise<Venue[]> => {
    const result = await pool.query('SELECT * FROM Venues ORDER BY name ASC');
    return result.rows;
};

export const listAdminVenues = async (options?: { search?: string; status?: 'active' | 'archived' | 'all' }): Promise<AdminVenueListItem[]> => {
    let whereClauses: string[] = [];
    let params: any[] = [];
    let idx = 1;

    if (options?.status === 'active') {
        whereClauses.push(`v.is_archived = false`);
    } else if (options?.status === 'archived') {
        whereClauses.push(`v.is_archived = true`);
    }

    if (options?.search && options.search.trim()) {
        whereClauses.push(`v.name ILIKE $${idx++}`);
        params.push(`%${options.search.trim()}%`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const venuesRes = await pool.query(`
        SELECT 
            v.id, 
            v.name, 
            v.is_archived, 
            v.created_at, 
            v.updated_at,
            COUNT(DISTINCT vs.id)::int as total_capacity,
            COUNT(DISTINCT s.id)::int as total_shows_count,
            COUNT(DISTINCT CASE WHEN s.start_time >= NOW() THEN s.id END)::int as upcoming_shows_count
        FROM Venues v
        LEFT JOIN VenueSeats vs ON v.id = vs.venue_id
        LEFT JOIN Shows s ON v.id = s.venue_id
        ${whereSql}
        GROUP BY v.id
        ORDER BY v.name ASC
    `, params);

    const categoriesRes = await pool.query(`
        SELECT 
            sc.id, 
            sc.venue_id, 
            sc.name, 
            COUNT(vs.id)::int as seat_count
        FROM SeatCategories sc
        LEFT JOIN VenueSeats vs ON sc.id = vs.category_id
        GROUP BY sc.id
        ORDER BY sc.name ASC
    `);

    return venuesRes.rows.map(venue => {
        const categories = categoriesRes.rows.filter(c => c.venue_id === venue.id);
        return {
            id: venue.id,
            name: venue.name,
            is_archived: venue.is_archived || false,
            total_capacity: Number(venue.total_capacity || 0),
            created_at: venue.created_at,
            updated_at: venue.updated_at,
            categories: categories.map(c => ({
                id: c.id,
                name: c.name,
                seat_count: Number(c.seat_count || 0)
            })),
            upcoming_shows_count: Number(venue.upcoming_shows_count || 0),
            total_shows_count: Number(venue.total_shows_count || 0)
        };
    });
};

export const getVenueById = async (venueId: string): Promise<VenueDetail | null> => {
    const client = await pool.connect();
    try {
        const venueRes = await client.query('SELECT * FROM Venues WHERE id = $1', [venueId]);
        if (venueRes.rows.length === 0) return null;

        const categoriesRes = await client.query('SELECT * FROM SeatCategories WHERE venue_id = $1 ORDER BY name ASC', [venueId]);
        const seatsRes = await client.query(`
            SELECT vs.id, vs.venue_id, vs.row, vs.col, vs.category_id, vs.created_at, sc.name as category_name
            FROM VenueSeats vs
            LEFT JOIN SeatCategories sc ON vs.category_id = sc.id
            WHERE vs.venue_id = $1 
            ORDER BY vs.row ASC, vs.col::int ASC, vs.col ASC
        `, [venueId]);

        const upcomingShowsRes = await client.query(`
            SELECT s.id, s.event_id, e.title as event_title, e.type as event_type, s.start_time, s.end_time,
                   COUNT(ss.id)::int as total_seats,
                   COUNT(CASE WHEN ss.status = 'BOOKED' THEN 1 END)::int as booked_seats
            FROM Shows s
            JOIN Events e ON s.event_id = e.id
            LEFT JOIN ShowSeats ss ON s.id = ss.show_id
            WHERE s.venue_id = $1 AND s.start_time >= NOW()
            GROUP BY s.id, e.title, e.type
            ORDER BY s.start_time ASC
            LIMIT 10
        `, [venueId]);

        const totalShowsRes = await client.query(`
            SELECT count(*)::int as total_shows_count FROM Shows WHERE venue_id = $1
        `, [venueId]);
        const totalShowsCount = Number(totalShowsRes.rows[0]?.total_shows_count || 0);

        return {
            ...venueRes.rows[0],
            is_archived: venueRes.rows[0].is_archived || false,
            categories: categoriesRes.rows,
            seats: seatsRes.rows,
            total_capacity: seatsRes.rows.length,
            has_shows: totalShowsCount > 0,
            total_shows_count: totalShowsCount,
            upcoming_shows: upcomingShowsRes.rows
        };
    } finally {
        client.release();
    }
};

export const createVenueWithLayout = async (
    name: string, 
    categories: { name: string }[], 
    seats: { row: string; col: string; categoryName: string }[]
): Promise<string> => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Create Venue
        const venueRes = await client.query(`
            INSERT INTO Venues (id, name, is_archived, created_at, updated_at) 
            VALUES (gen_random_uuid(), $1, false, NOW(), NOW()) 
            RETURNING id
        `, [name]);
        const venueId = venueRes.rows[0].id;

        // 2. Create Categories
        const catMap = new Map<string, string>();
        for (const cat of categories) {
            const catRes = await client.query(`
                INSERT INTO SeatCategories (id, venue_id, name, created_at) 
                VALUES (gen_random_uuid(), $1, $2, NOW()) 
                RETURNING id
            `, [venueId, cat.name.trim()]);
            catMap.set(cat.name.trim(), catRes.rows[0].id);
        }

        // 3. Create Seats
        if (seats.length > 0) {
            const values: any[] = [];
            const placeholders: string[] = [];
            let idx = 1;
            for (const seat of seats) {
                const catId = catMap.get(seat.categoryName.trim());
                if (!catId) {
                    throw new Error(`Category '${seat.categoryName}' not found for seat ${seat.row}-${seat.col}`);
                }
                placeholders.push(`(gen_random_uuid(), $${idx++}, $${idx++}, $${idx++}, $${idx++}, NOW())`);
                values.push(venueId, seat.row.toUpperCase(), seat.col, catId);
            }
            const seatQuery = `
                INSERT INTO VenueSeats (id, venue_id, row, col, category_id, created_at) 
                VALUES ${placeholders.join(', ')}
            `;
            await client.query(seatQuery, values);
        }

        await client.query('COMMIT');
        return venueId;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

export const updateVenue = async (venueId: string, data: UpdateVenueDTO): Promise<Venue | null> => {
    const sets: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (data.name !== undefined) {
        sets.push(`name = $${idx++}`);
        values.push(data.name.trim());
    }

    if (data.is_archived !== undefined) {
        sets.push(`is_archived = $${idx++}`);
        values.push(Boolean(data.is_archived));
    }

    if (sets.length === 0) {
        const res = await pool.query('SELECT * FROM Venues WHERE id = $1', [venueId]);
        return res.rows[0] || null;
    }

    sets.push(`updated_at = NOW()`);
    values.push(venueId);

    const query = `
        UPDATE Venues
        SET ${sets.join(', ')}
        WHERE id = $${idx}
        RETURNING *
    `;

    const res = await pool.query(query, values);
    return res.rows[0] || null;
};

export const setVenueArchived = async (venueId: string, isArchived: boolean): Promise<Venue | null> => {
    const res = await pool.query(`
        UPDATE Venues
        SET is_archived = $2, updated_at = NOW()
        WHERE id = $1
        RETURNING *
    `, [venueId, isArchived]);
    return res.rows[0] || null;
};

export const updateVenueLayout = async (
    venueId: string, 
    categories: { id?: string; name: string }[], 
    seats: { row: string; col: string; categoryName: string }[]
): Promise<VenueDetail> => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. Check if venue exists
        const venueRes = await client.query('SELECT * FROM Venues WHERE id = $1 FOR UPDATE', [venueId]);
        if (venueRes.rows.length === 0) {
            throw new Error('NOT_FOUND: Venue not found');
        }

        // 2. Safety Check: Verify if shows exist for this venue
        const showsCountRes = await client.query(`
            SELECT count(*)::int as count FROM Shows WHERE venue_id = $1
        `, [venueId]);
        const showsCount = Number(showsCountRes.rows[0].count || 0);

        if (showsCount > 0) {
            // Venue has active/past shows. Check if existing VenueSeats or SeatCategories are locked.
            const showSeatsCountRes = await client.query(`
                SELECT count(*)::int as count FROM ShowSeats WHERE venue_id = $1
            `, [venueId]);
            const showSeatsCount = Number(showSeatsCountRes.rows[0].count || 0);

            if (showSeatsCount > 0) {
                // If there are existing ShowSeats referencing this venue, deleting seats is restricted by FK.
                // Disallow destructive layout overwrite on active venues with shows.
                throw new Error('VALIDATION_FAILED: Cannot modify layout of a venue with existing scheduled shows. Create a new venue or archive this venue to preserve historical show topology.');
            }
        }

        // 3. Clear existing VenueSeats and SeatCategories for this venue
        await client.query('DELETE FROM VenueSeats WHERE venue_id = $1', [venueId]);
        await client.query('DELETE FROM SeatCategories WHERE venue_id = $1', [venueId]);

        // 4. Insert new categories
        const catMap = new Map<string, string>();
        for (const cat of categories) {
            const catRes = await client.query(`
                INSERT INTO SeatCategories (id, venue_id, name, created_at) 
                VALUES (gen_random_uuid(), $1, $2, NOW()) 
                RETURNING id
            `, [venueId, cat.name.trim()]);
            catMap.set(cat.name.trim(), catRes.rows[0].id);
        }

        // 5. Insert new seats
        if (seats.length > 0) {
            const values: any[] = [];
            const placeholders: string[] = [];
            let idx = 1;
            for (const seat of seats) {
                const catId = catMap.get(seat.categoryName.trim());
                if (!catId) {
                    throw new Error(`Category '${seat.categoryName}' not found for seat ${seat.row}-${seat.col}`);
                }
                placeholders.push(`(gen_random_uuid(), $${idx++}, $${idx++}, $${idx++}, $${idx++}, NOW())`);
                values.push(venueId, seat.row.toUpperCase(), seat.col, catId);
            }
            const seatQuery = `
                INSERT INTO VenueSeats (id, venue_id, row, col, category_id, created_at) 
                VALUES ${placeholders.join(', ')}
            `;
            await client.query(seatQuery, values);
        }

        await client.query(`UPDATE Venues SET updated_at = NOW() WHERE id = $1`, [venueId]);

        await client.query('COMMIT');

        const detail = await getVenueById(venueId);
        return detail!;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

export const listSeatCategoriesByVenue = async (venueId: string): Promise<SeatCategory[]> => {
    const res = await pool.query('SELECT * FROM SeatCategories WHERE venue_id = $1 ORDER BY name ASC', [venueId]);
    return res.rows;
};

export const createSeatCategory = async (venueId: string, name: string): Promise<SeatCategory> => {
    const venueCheck = await pool.query('SELECT id FROM Venues WHERE id = $1', [venueId]);
    if (venueCheck.rowCount === 0) {
        throw new Error('NOT_FOUND: Venue not found');
    }
    const res = await pool.query(`
        INSERT INTO SeatCategories (id, venue_id, name, created_at)
        VALUES (gen_random_uuid(), $1, $2, NOW())
        RETURNING *
    `, [venueId, name.trim()]);
    return res.rows[0];
};

export const updateSeatCategory = async (venueId: string, categoryId: string, name: string): Promise<SeatCategory | null> => {
    const res = await pool.query(`
        UPDATE SeatCategories
        SET name = $3
        WHERE id = $2 AND venue_id = $1
        RETURNING *
    `, [venueId, categoryId, name.trim()]);
    return res.rows[0] || null;
};

export const getAdminDashboardMetrics = async (): Promise<AdminDashboardMetrics> => {
    const client = await pool.connect();
    try {
        // Venues counts
        const venuesRes = await client.query(`
            SELECT 
                COUNT(*)::int as total_venues,
                COUNT(CASE WHEN is_archived = false THEN 1 END)::int as active_venues,
                COUNT(CASE WHEN is_archived = true THEN 1 END)::int as archived_venues
            FROM Venues
        `);

        // Total capacity across active venues
        const capacityRes = await client.query(`
            SELECT COUNT(vs.id)::int as total_capacity
            FROM VenueSeats vs
            JOIN Venues v ON vs.venue_id = v.id
            WHERE v.is_archived = false
        `);

        // Distinct categories count
        const categoriesRes = await client.query(`
            SELECT COUNT(DISTINCT name)::int as total_categories
            FROM SeatCategories
        `);

        // Shows & Events
        const showsRes = await client.query(`
            SELECT 
                COUNT(CASE WHEN start_time >= NOW() THEN 1 END)::int as upcoming_shows
            FROM Shows
        `);

        const eventsRes = await client.query(`
            SELECT COUNT(*)::int as active_events
            FROM Events
        `);

        // Bookings & Revenue
        const bookingsRes = await client.query(`
            SELECT 
                COUNT(CASE WHEN status = 'CONFIRMED' THEN 1 END)::int as total_bookings
            FROM Bookings
        `);

        const revenueRes = await client.query(`
            SELECT COALESCE(SUM(bi.price_at_booking_minor), 0)::bigint as confirmed_revenue_minor
            FROM BookingItems bi
            JOIN Bookings b ON bi.booking_id = b.id
            WHERE b.status = 'CONFIRMED'
        `);

        // Recent Activity Feed
        const recentVenuesRes = await client.query(`
            SELECT id, name as title, 'Venue Created' as subtitle, 'VENUE_CREATED' as type, created_at as timestamp
            FROM Venues
            ORDER BY created_at DESC
            LIMIT 3
        `);

        const recentShowsRes = await client.query(`
            SELECT s.id, e.title || ' @ ' || v.name as title, 'Show Scheduled' as subtitle, 'SHOW_SCHEDULED' as type, s.created_at as timestamp
            FROM Shows s
            JOIN Events e ON s.event_id = e.id
            JOIN Venues v ON s.venue_id = v.id
            ORDER BY s.created_at DESC
            LIMIT 3
        `);

        const recentBookingsRes = await client.query(`
            SELECT b.id, 'Booking ' || b.booking_reference as title, 
                   CASE WHEN b.status = 'CONFIRMED' THEN 'Booking Confirmed' ELSE 'Booking Cancelled' END as subtitle,
                   CASE WHEN b.status = 'CONFIRMED' THEN 'BOOKING_CONFIRMED' ELSE 'BOOKING_CANCELLED' END as type,
                   b.created_at as timestamp
            FROM Bookings b
            ORDER BY b.created_at DESC
            LIMIT 4
        `);

        const allActivities = [
            ...recentVenuesRes.rows,
            ...recentShowsRes.rows,
            ...recentBookingsRes.rows
        ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, 8);

        return {
            total_venues: Number(venuesRes.rows[0]?.total_venues || 0),
            active_venues: Number(venuesRes.rows[0]?.active_venues || 0),
            archived_venues: Number(venuesRes.rows[0]?.archived_venues || 0),
            total_capacity: Number(capacityRes.rows[0]?.total_capacity || 0),
            total_categories: Number(categoriesRes.rows[0]?.total_categories || 0),
            upcoming_shows: Number(showsRes.rows[0]?.upcoming_shows || 0),
            active_events: Number(eventsRes.rows[0]?.active_events || 0),
            total_bookings: Number(bookingsRes.rows[0]?.total_bookings || 0),
            confirmed_revenue_minor: Number(revenueRes.rows[0]?.confirmed_revenue_minor || 0),
            recent_activity: allActivities.map(act => ({
                id: act.id,
                type: act.type,
                title: act.title,
                subtitle: act.subtitle,
                timestamp: act.timestamp
            }))
        };
    } finally {
        client.release();
    }
};

