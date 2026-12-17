
import pool from "../config/db.js";

// ------------------------------------------------------------
// HELPERS
// ------------------------------------------------------------

const getDefaultCalendar = async (client = pool) => {
  const result = await client.query(
    `SELECT *
     FROM business_calendars
     WHERE is_default = TRUE
       AND is_active = TRUE
     ORDER BY id
     LIMIT 1`
  );

  return result.rows[0] || null;
};

const isValidTime = (value) =>
  typeof value === "string" &&
  /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value);

// Convert HH:MM or HH:MM:SS into seconds for accurate comparison.
const timeToSeconds = (value) => {
  const [hours, minutes, seconds = "0"] = value.split(":");

  return (
    Number(hours) * 3600 +
    Number(minutes) * 60 +
    Number(seconds)
  );
};

const isValidDate = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

const isPositiveInteger = (value) =>
  typeof value === "string" &&
  /^\d+$/.test(value) &&
  Number.isSafeInteger(Number(value)) &&
  Number(value) > 0;

// ------------------------------------------------------------
// GET BUSINESS CALENDAR
// GET /api/v1/business-calendar
// ------------------------------------------------------------

export const getBusinessCalendar = async (req, res) => {
  try {
    const calendar = await getDefaultCalendar();

    if (!calendar) {
      return res.status(404).json({
        success: false,
        message: "No active default Business Calendar was found.",
      });
    }

    const [workingDaysResult, holidaysResult] = await Promise.all([
      pool.query(
        `SELECT
           id,
           calendar_id,
           day_of_week,
           occurrence_in_month,
           is_working_day,
           start_time,
           end_time
         FROM business_calendar_working_days
         WHERE calendar_id = $1
         ORDER BY day_of_week, occurrence_in_month NULLS FIRST`,
        [calendar.id]
      ),

      pool.query(
        `SELECT
           id,
           calendar_id,
           holiday_name,
           TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date,
           description,
           is_recurring,
           created_at
         FROM business_calendar_holidays
         WHERE calendar_id = $1
         ORDER BY holiday_date, holiday_name`,
        [calendar.id]
      ),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        calendar,
        workingDays: workingDaysResult.rows,
        holidays: holidaysResult.rows,
      },
    });
  } catch (error) {
    console.error("Get Business Calendar error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve Business Calendar settings.",
    });
  }
};

// ------------------------------------------------------------
// UPDATE CALENDAR SETTINGS
// PUT /api/v1/business-calendar/settings
// ------------------------------------------------------------

export const updateCalendarSettings = async (req, res) => {
  let client;
  let transactionStarted = false;

  try {
    const { name, timezone } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof timezone !== "string" ||
      !timezone.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Calendar name and timezone are required.",
      });
    }

    const trimmedName = name.trim();
    const trimmedTimezone = timezone.trim();

    // Validate the timezone using the built-in Intl API.
    try {
      new Intl.DateTimeFormat("en-US", {
        timeZone: trimmedTimezone,
      });
    } catch {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid timezone.",
      });
    }

    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    const calendar = await getDefaultCalendar(client);

    if (!calendar) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "No active default Business Calendar was found.",
      });
    }

    const result = await client.query(
      `UPDATE business_calendars
       SET name = $1,
           timezone = $2,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [trimmedName, trimmedTimezone, calendar.id]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(200).json({
      success: true,
      message: "Business Calendar settings updated successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Rollback Business Calendar settings error:",
          rollbackError
        );
      }
    }

    console.error("Update Business Calendar settings error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update Business Calendar settings.",
    });
  } finally {
    client?.release();
  }
};

// ------------------------------------------------------------
// UPDATE WORKING-DAY SCHEDULE
// PUT /api/v1/business-calendar/working-days
// ------------------------------------------------------------

export const updateWorkingDays = async (req, res) => {
  let client;
  let transactionStarted = false;

  try {
    const { workingDays } = req.body;

    if (!Array.isArray(workingDays) || workingDays.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid working-day schedule.",
      });
    }

    const seenDays = new Set();

    // Validate the complete request before starting a transaction.
    for (const day of workingDays) {
      if (!day || typeof day !== "object" || Array.isArray(day)) {
        return res.status(400).json({
          success: false,
          message: "The working-day schedule contains an invalid entry.",
        });
      }

      const dayOfWeek = Number(day.day_of_week);

      const occurrence =
        day.occurrence_in_month === null ||
        day.occurrence_in_month === undefined
          ? null
          : Number(day.occurrence_in_month);

      const key = `${dayOfWeek}-${occurrence ?? "all"}`;

      if (
        !Number.isInteger(dayOfWeek) ||
        dayOfWeek < 1 ||
        dayOfWeek > 7 ||
        (occurrence !== null &&
          (!Number.isInteger(occurrence) ||
            occurrence < 1 ||
            occurrence > 5)) ||
        typeof day.is_working_day !== "boolean" ||
        seenDays.has(key)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "The working-day schedule contains invalid or duplicate entries.",
        });
      }

      seenDays.add(key);

      if (day.is_working_day) {
        if (
          !isValidTime(day.start_time) ||
          !isValidTime(day.end_time) ||
          timeToSeconds(day.start_time) >= timeToSeconds(day.end_time)
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Working days must have valid start and end times. The end time must be later than the start time on the same day.",
          });
        }
      }
    }

    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    const calendar = await getDefaultCalendar(client);

    if (!calendar) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "No active default Business Calendar was found.",
      });
    }

    // Upsert only the entries submitted by the frontend.
    // Omitted working-day entries remain unchanged.
    // Uses the existing uq_business_calendar_schedule unique index.
    for (const day of workingDays) {
      const occurrence =
        day.occurrence_in_month === null ||
        day.occurrence_in_month === undefined
          ? null
          : Number(day.occurrence_in_month);

      const startTime = day.is_working_day ? day.start_time : null;
      const endTime = day.is_working_day ? day.end_time : null;

      await client.query(
        `INSERT INTO business_calendar_working_days (
           calendar_id,
           day_of_week,
           occurrence_in_month,
           is_working_day,
           start_time,
           end_time
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (
           calendar_id,
           day_of_week,
           (COALESCE(occurrence_in_month::integer, 0))
         )
         DO UPDATE SET
           is_working_day = EXCLUDED.is_working_day,
           start_time = EXCLUDED.start_time,
           end_time = EXCLUDED.end_time`,
        [
          calendar.id,
          Number(day.day_of_week),
          occurrence,
          day.is_working_day,
          startTime,
          endTime,
        ]
      );
    }

    const result = await client.query(
      `SELECT
         id,
         calendar_id,
         day_of_week,
         occurrence_in_month,
         is_working_day,
         start_time,
         end_time
       FROM business_calendar_working_days
       WHERE calendar_id = $1
       ORDER BY day_of_week, occurrence_in_month NULLS FIRST`,
      [calendar.id]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return res.status(200).json({
      success: true,
      message: "Working-day schedule updated successfully.",
      data: result.rows,
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Rollback working-day schedule error:",
          rollbackError
        );
      }
    }

    console.error("Update working-day schedule error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update the working-day schedule.",
    });
  } finally {
    client?.release();
  }
};

// ------------------------------------------------------------
// ADD HOLIDAY
// POST /api/v1/business-calendar/holidays
// ------------------------------------------------------------

export const createHoliday = async (req, res) => {
  try {
    const {
      holiday_name,
      holiday_date,
      description = null,
      is_recurring = false,
    } = req.body;

    if (
      typeof holiday_name !== "string" ||
      !holiday_name.trim() ||
      !isValidDate(holiday_date) ||
      typeof is_recurring !== "boolean" ||
      (description !== null &&
        description !== undefined &&
        typeof description !== "string")
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Please provide a valid holiday name, date, description, and recurrence setting.",
      });
    }

    const calendar = await getDefaultCalendar();

    if (!calendar) {
      return res.status(404).json({
        success: false,
        message: "No active default Business Calendar was found.",
      });
    }

    const result = await pool.query(
      `INSERT INTO business_calendar_holidays (
         calendar_id,
         holiday_name,
         holiday_date,
         description,
         is_recurring
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING
        id,
        calendar_id,
        holiday_name,
        TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date,
        description,
        is_recurring,
        created_at`,
      [
        calendar.id,
        holiday_name.trim(),
        holiday_date,
        typeof description === "string" && description.trim()
          ? description.trim()
          : null,
        is_recurring,
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Holiday added successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Create holiday error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to add the holiday.",
    });
  }
};

// ------------------------------------------------------------
// UPDATE HOLIDAY
// PUT /api/v1/business-calendar/holidays/:id
// ------------------------------------------------------------

export const updateHoliday = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      holiday_name,
      holiday_date,
      description = null,
      is_recurring = false,
    } = req.body;

    if (
      !isPositiveInteger(id) ||
      typeof holiday_name !== "string" ||
      !holiday_name.trim() ||
      !isValidDate(holiday_date) ||
      typeof is_recurring !== "boolean" ||
      (description !== null &&
        description !== undefined &&
        typeof description !== "string")
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid holiday details.",
      });
    }

    const calendar = await getDefaultCalendar();

    if (!calendar) {
      return res.status(404).json({
        success: false,
        message: "No active default Business Calendar was found.",
      });
    }

    const result = await pool.query(
      `UPDATE business_calendar_holidays
       SET holiday_name = $1,
           holiday_date = $2,
           description = $3,
           is_recurring = $4
       WHERE id = $5
         AND calendar_id = $6
       RETURNING
        id,
        calendar_id,
        holiday_name,
        TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date,
        description,
        is_recurring,
        created_at`,
      [
        holiday_name.trim(),
        holiday_date,
        typeof description === "string" && description.trim()
          ? description.trim()
          : null,
        is_recurring,
        Number(id),
        calendar.id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Holiday not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Holiday updated successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Update holiday error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update the holiday.",
    });
  }
};

// ------------------------------------------------------------
// DELETE HOLIDAY
// DELETE /api/v1/business-calendar/holidays/:id
// ------------------------------------------------------------

export const deleteHoliday = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isPositiveInteger(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid holiday ID.",
      });
    }

    const calendar = await getDefaultCalendar();

    if (!calendar) {
      return res.status(404).json({
        success: false,
        message: "No active default Business Calendar was found.",
      });
    }

    const result = await pool.query(
      `DELETE FROM business_calendar_holidays
       WHERE id = $1
         AND calendar_id = $2
       RETURNING id`,
      [Number(id), calendar.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Holiday not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Holiday deleted successfully.",
    });
  } catch (error) {
    console.error("Delete holiday error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete the holiday.",
    });
  }
};
