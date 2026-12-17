
BEGIN;

WITH new_calendar AS (
    INSERT INTO business_calendars (
        name,
        timezone,
        is_default,
        is_active
    )
    SELECT
        'Howell Standard Business Calendar',
        'Asia/Kolkata',
        TRUE,
        TRUE
    WHERE NOT EXISTS (
        SELECT 1
        FROM business_calendars
        WHERE is_default = TRUE
    )
    RETURNING id
),
selected_calendar AS (
    SELECT id FROM new_calendar

    UNION ALL

    SELECT id
    FROM business_calendars
    WHERE is_default = TRUE
    LIMIT 1
)
INSERT INTO business_calendar_working_days (
    calendar_id,
    day_of_week,
    occurrence_in_month,
    is_working_day,
    start_time,
    end_time
)
SELECT
    c.id,
    schedule.day_of_week,
    schedule.occurrence_in_month,
    schedule.is_working_day,
    CASE WHEN schedule.is_working_day
         THEN TIME '10:00' ELSE NULL END,
    CASE WHEN schedule.is_working_day
         THEN TIME '18:30' ELSE NULL END
FROM selected_calendar c
CROSS JOIN (
    VALUES
        (1, NULL::SMALLINT, TRUE),  -- Monday
        (2, NULL::SMALLINT, TRUE),  -- Tuesday
        (3, NULL::SMALLINT, TRUE),  -- Wednesday
        (4, NULL::SMALLINT, TRUE),  -- Thursday
        (5, NULL::SMALLINT, TRUE),  -- Friday
        (6, 1::SMALLINT, TRUE),     -- 1st Saturday
        (6, 2::SMALLINT, FALSE),    -- 2nd Saturday
        (6, 3::SMALLINT, TRUE),     -- 3rd Saturday
        (6, 4::SMALLINT, FALSE),    -- 4th Saturday
        (6, 5::SMALLINT, TRUE),     -- 5th Saturday
        (7, NULL::SMALLINT, FALSE)  -- Sunday
) AS schedule (
    day_of_week,
    occurrence_in_month,
    is_working_day
)
WHERE NOT EXISTS (
    SELECT 1
    FROM business_calendar_working_days existing
    WHERE existing.calendar_id = c.id
);

COMMIT;
