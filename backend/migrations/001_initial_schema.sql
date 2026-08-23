-- 1. Roles and Users
CREATE TABLE Roles (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL CHECK (name IN ('CUSTOMER', 'ORGANISER', 'ADMIN'))
);

CREATE TABLE Users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role_id VARCHAR(50) NOT NULL REFERENCES Roles(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Venues Hierarchy
CREATE TABLE Venues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    is_archived BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE SeatCategories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id UUID NOT NULL REFERENCES Venues(id) ON DELETE RESTRICT,
    name VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (id, venue_id)
);

CREATE TABLE VenueSeats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id UUID NOT NULL REFERENCES Venues(id) ON DELETE RESTRICT,
    row VARCHAR(10) NOT NULL,
    col VARCHAR(10) NOT NULL,
    category_id UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (id, venue_id),
    FOREIGN KEY (category_id, venue_id) REFERENCES SeatCategories(id, venue_id) ON DELETE RESTRICT
);

-- 3. Events Hierarchy
CREATE TYPE event_type AS ENUM ('MOVIE', 'CONCERT');
CREATE TYPE event_status AS ENUM ('DRAFT', 'PUBLISHED');

CREATE TABLE Events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    organiser_id UUID NOT NULL REFERENCES Users(id) ON DELETE RESTRICT,
    type event_type NOT NULL,
    status event_status DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE Shows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES Events(id) ON DELETE RESTRICT,
    venue_id UUID NOT NULL REFERENCES Venues(id) ON DELETE RESTRICT,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    booking_ends_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (id, venue_id),
    CHECK (end_time > start_time),
    CHECK (booking_ends_at <= start_time)
);

CREATE TYPE show_seat_status AS ENUM ('AVAILABLE', 'HELD', 'BOOKED');

CREATE TABLE ShowSeats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    show_id UUID NOT NULL,
    venue_seat_id UUID NOT NULL,
    venue_id UUID NOT NULL,
    status show_seat_status DEFAULT 'AVAILABLE',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (show_id, venue_seat_id),
    FOREIGN KEY (show_id, venue_id) REFERENCES Shows(id, venue_id) ON DELETE RESTRICT,
    FOREIGN KEY (venue_seat_id, venue_id) REFERENCES VenueSeats(id, venue_id) ON DELETE RESTRICT
);

-- 4. Pricing
CREATE TABLE ShowPricing (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    show_id UUID NOT NULL,
    category_id UUID NOT NULL,
    venue_id UUID NOT NULL,
    price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (show_id, category_id),
    FOREIGN KEY (show_id, venue_id) REFERENCES Shows(id, venue_id) ON DELETE RESTRICT,
    FOREIGN KEY (category_id, venue_id) REFERENCES SeatCategories(id, venue_id) ON DELETE RESTRICT
);

-- 5. Holds
CREATE TYPE hold_status AS ENUM ('ACTIVE', 'EXPIRED', 'CONVERTED', 'CANCELLED');

CREATE TABLE Holds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES Users(id) ON DELETE RESTRICT,
    show_id UUID NOT NULL REFERENCES Shows(id) ON DELETE RESTRICT,
    expires_at TIMESTAMPTZ NOT NULL,
    status hold_status DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CHECK (expires_at > created_at)
);

CREATE TABLE HoldSeats (
    hold_id UUID NOT NULL REFERENCES Holds(id) ON DELETE RESTRICT,
    show_seat_id UUID NOT NULL REFERENCES ShowSeats(id) ON DELETE RESTRICT,
    PRIMARY KEY (hold_id, show_seat_id)
);

-- 6. Bookings
CREATE TYPE booking_status AS ENUM ('CONFIRMED', 'CANCELLED');

CREATE TABLE Bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES Users(id) ON DELETE RESTRICT,
    show_id UUID NOT NULL REFERENCES Shows(id) ON DELETE RESTRICT,
    status booking_status DEFAULT 'CONFIRMED',
    booking_reference VARCHAR(100) UNIQUE NOT NULL,
    idempotency_key VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (customer_id, idempotency_key)
);

CREATE TABLE BookingItems (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES Bookings(id) ON DELETE RESTRICT,
    show_seat_id UUID NOT NULL REFERENCES ShowSeats(id) ON DELETE RESTRICT,
    price_at_booking_minor INTEGER NOT NULL CHECK (price_at_booking_minor >= 0),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Waitlist
CREATE TYPE waitlist_status AS ENUM ('ACTIVE', 'FULFILLED', 'CANCELLED');

CREATE TABLE Waitlists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES Users(id) ON DELETE RESTRICT,
    show_id UUID NOT NULL REFERENCES Shows(id) ON DELETE RESTRICT,
    category_id UUID NOT NULL,
    venue_id UUID NOT NULL,
    joined_at TIMESTAMPTZ DEFAULT NOW(),
    status waitlist_status DEFAULT 'ACTIVE',
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    FOREIGN KEY (show_id, venue_id) REFERENCES Shows(id, venue_id) ON DELETE RESTRICT,
    FOREIGN KEY (category_id, venue_id) REFERENCES SeatCategories(id, venue_id) ON DELETE RESTRICT
);

-- Unique active entry per customer/show/category
CREATE UNIQUE INDEX idx_waitlist_unique_active ON Waitlists (customer_id, show_id, category_id) WHERE status = 'ACTIVE';

-- 8. Waitlist Offers
CREATE TYPE waitlist_offer_status AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'DECLINED');

CREATE TABLE WaitlistOffers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    waitlist_id UUID NOT NULL REFERENCES Waitlists(id) ON DELETE RESTRICT,
    hold_id UUID NOT NULL REFERENCES Holds(id) ON DELETE RESTRICT,
    token UUID UNIQUE DEFAULT gen_random_uuid(),
    expires_at TIMESTAMPTZ NOT NULL,
    status waitlist_offer_status DEFAULT 'PENDING',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CHECK (expires_at > created_at)
);

-- 9. Outbox Emails
CREATE TYPE outbox_status AS ENUM ('PENDING', 'SENT', 'FAILED');

CREATE TABLE Outbox_Emails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID REFERENCES Bookings(id) ON DELETE RESTRICT,
    waitlist_offer_id UUID REFERENCES WaitlistOffers(id) ON DELETE SET NULL,
    payload JSONB NOT NULL,
    status outbox_status DEFAULT 'PENDING',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. Structural venue protection triggers
CREATE OR REPLACE FUNCTION check_venue_mutability() RETURNS TRIGGER AS $$
BEGIN
    -- If old.venue_id is referenced in Shows, abort.
    IF EXISTS (SELECT 1 FROM Shows WHERE venue_id = OLD.venue_id) THEN
        RAISE EXCEPTION 'Cannot modify structural venue data once referenced by a published show';
    END IF;
    
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER prevent_venueseat_modification
    BEFORE UPDATE OR DELETE ON VenueSeats
    FOR EACH ROW
    EXECUTE FUNCTION check_venue_mutability();

CREATE TRIGGER prevent_seatcategory_modification
    BEFORE UPDATE OR DELETE ON SeatCategories
    FOR EACH ROW
    EXECUTE FUNCTION check_venue_mutability();

-- 11. Indexes
CREATE INDEX idx_showseats_status_show ON ShowSeats (show_id, status);
CREATE INDEX idx_holds_active_expiry ON Holds (status, expires_at);
CREATE INDEX idx_waitlist_queue ON Waitlists (show_id, category_id, joined_at, id) WHERE status = 'ACTIVE';
CREATE INDEX idx_events_search ON Events (type, status);
CREATE INDEX idx_bookings_customer ON Bookings (customer_id);
CREATE INDEX idx_outbox_pending ON Outbox_Emails (status);
CREATE INDEX idx_shows_event ON Shows (event_id);
CREATE INDEX idx_shows_venue ON Shows (venue_id);
CREATE INDEX idx_holdseats_hold ON HoldSeats (hold_id);
CREATE INDEX idx_bookingitems_booking ON BookingItems (booking_id);
CREATE INDEX idx_waitlistoffers_waitlist ON WaitlistOffers (waitlist_id);
CREATE INDEX idx_waitlistoffers_token ON WaitlistOffers (token);
