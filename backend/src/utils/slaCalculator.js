const MINUTE_MS = 60 * 1000;

const getLocalDateTime = (date, timezone) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    monthDay: `${values.month}-${values.day}`,
    hour: Number(values.hour),
    minute: Number(values.minute),
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
};

const getDayOfWeek = (year, month, day) => {
  const jsDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
};

const parseTimeToMinutes = (time) => {
  const [hours, minutes] = String(time).split(":").map(Number);
  return hours * 60 + minutes;
};

const parseTarget = (target) => {
  const value = String(target).trim().toLowerCase();

  const match = value.match(
    /^(\d+(?:\.\d+)?)\s+(minute|minutes|business hour|business hours|business day|business days)$/
  );

  if (!match) {
    throw new Error(`Unsupported SLA target format: ${target}`);
  }

  const amount = Number(match[1]);
  const unit = match[2];

  if (unit.startsWith("minute")) {
    return { minutes: amount, businessTime: false };
  }

  if (unit.startsWith("business hour")) {
    return { minutes: amount * 60, businessTime: true };
  }

  // One business day is 8 hours 30 minutes.
  return { minutes: amount * 510, businessTime: true };
};

const loadBusinessCalendar = async (client) => {
  const calendarResult = await client.query(`
    SELECT id, name, timezone
    FROM business_calendars
    WHERE is_default = TRUE
      AND is_active = TRUE
    LIMIT 1
  `);

  const calendar = calendarResult.rows[0];

  if (!calendar) {
    throw new Error("No active default business calendar is configured.");
  }

  const workingDaysResult = await client.query(
    `
      SELECT
        day_of_week,
        occurrence_in_month,
        is_working_day,
        start_time,
        end_time
      FROM business_calendar_working_days
      WHERE calendar_id = $1
    `,
    [calendar.id]
  );

  const holidaysResult = await client.query(
    `
      SELECT
        TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date,
        is_recurring
      FROM business_calendar_holidays
      WHERE calendar_id = $1
    `,
    [calendar.id]
  );

  return {
    calendar,
    workingDays: workingDaysResult.rows,
    holidays: holidaysResult.rows,
  };
};

const calculateBusinessMinutesBetween = (
  startDate,
  endDate,
  calendarData
) => {
  let cursor = new Date(startDate);
  const end = new Date(endDate);

  let workingMinutes = 0;
  let iterations = 0;

  // Same safety limit used by the existing business-time calculator.
  const maxIterations = 525600;

  while (cursor < end) {
    if (iterations >= maxIterations) {
      throw new Error(
        "Unable to calculate paused business time within the safety limit."
      );
    }

    if (isWorkingMinute(cursor, calendarData)) {
      workingMinutes += 1;
    }

    cursor = new Date(cursor.getTime() + MINUTE_MS);
    iterations += 1;
  }

  return workingMinutes;
};

const isWorkingMinute = (date, calendarData) => {
  const { calendar, workingDays, holidays } = calendarData;
  const local = getLocalDateTime(date, calendar.timezone);

  const holiday = holidays.some((item) => {
    if (item.is_recurring) {
      return item.holiday_date.slice(5) === local.monthDay;
    }

    return item.holiday_date === local.date;
  });

  if (holiday) return false;

  const dayOfWeek = getDayOfWeek(
    local.year,
    local.month,
    local.day
  );

  const occurrence = Math.ceil(local.day / 7);

  const schedule = workingDays.find(
    (item) =>
      Number(item.day_of_week) === dayOfWeek &&
      (
        item.occurrence_in_month === null ||
        Number(item.occurrence_in_month) === occurrence
      )
  );

  if (!schedule || !schedule.is_working_day) return false;

  const currentMinutes = local.hour * 60 + local.minute;
  const startMinutes = parseTimeToMinutes(schedule.start_time);
  const endMinutes = parseTimeToMinutes(schedule.end_time);

  return (
    currentMinutes >= startMinutes &&
    currentMinutes < endMinutes
  );
};

const addBusinessMinutes = (
  startDate,
  businessMinutes,
  calendarData
) => {
  let cursor = new Date(startDate);
  let remainingMinutes = businessMinutes;

  // Safety limit: approximately one year of minute-by-minute searching.
  const maxIterations = 525600;

  for (let iteration = 0; remainingMinutes > 0; iteration += 1) {
    if (iteration >= maxIterations) {
      throw new Error("Unable to calculate SLA deadline within the safety limit.");
    }

    if (isWorkingMinute(cursor, calendarData)) {
      remainingMinutes -= 1;
    }

    cursor = new Date(cursor.getTime() + MINUTE_MS);
  }

  return cursor;
};

/**
 * Calculates response and resolution deadlines for a new ticket.
 *
 * Critical response time is elapsed calendar time.
 * All other targets use the configured business calendar.
 */
export const calculateSlaDeadlines = async (
  client,
  priority,
  createdAt = new Date()
) => {
  const policyResult = await client.query(
    `
      SELECT response_target, resolution_target
      FROM sla_policies
      WHERE LOWER(priority) = LOWER($1)
      LIMIT 1
    `,
    [priority]
  );

  const policy = policyResult.rows[0];

  if (!policy) {
    throw new Error(`No SLA policy found for priority: ${priority}`);
  }

  const responseTarget = parseTarget(policy.response_target);
  const resolutionTarget = parseTarget(policy.resolution_target);

  const calendarData = await loadBusinessCalendar(client);
  const startDate = new Date(createdAt);

  const responseDeadline = responseTarget.businessTime
    ? addBusinessMinutes(
        startDate,
        responseTarget.minutes,
        calendarData
      )
    : new Date(startDate.getTime() + responseTarget.minutes * MINUTE_MS);

  const resolutionDeadline = resolutionTarget.businessTime
    ? addBusinessMinutes(
        startDate,
        resolutionTarget.minutes,
        calendarData
      )
    : new Date(startDate.getTime() + resolutionTarget.minutes * MINUTE_MS);

  return {
    responseDeadline,
    resolutionDeadline,
  };
};

/**
 * Calculates the duration to add back to SLA deadlines
 * when a ticket leaves Pending.
 *
 * Business-time targets receive only overlapping working minutes.
 * Calendar-time targets receive the full elapsed duration.
 */
export const calculateSlaPauseDurations = async (
  client,
  priority,
  pendingStartedAt,
  resumedAt = new Date()
) => {
  const startDate = new Date(pendingStartedAt);
  const endDate = new Date(resumedAt);

  if (
    !pendingStartedAt ||
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    endDate <= startDate
  ) {
    return {
      responsePauseMs: 0,
      resolutionPauseMs: 0,
    };
  }

  const policyResult = await client.query(
    `
      SELECT response_target, resolution_target
      FROM sla_policies
      WHERE LOWER(priority) = LOWER($1)
      LIMIT 1
    `,
    [priority]
  );

  const policy = policyResult.rows[0];

  if (!policy) {
    throw new Error(`No SLA policy found for priority: ${priority}`);
  }

  const responseTarget = parseTarget(policy.response_target);
  const resolutionTarget = parseTarget(policy.resolution_target);

  const elapsedMs = endDate.getTime() - startDate.getTime();

  let businessPauseMs = 0;

  if (responseTarget.businessTime || resolutionTarget.businessTime) {
    const calendarData = await loadBusinessCalendar(client);

    businessPauseMs =
      calculateBusinessMinutesBetween(
        startDate,
        endDate,
        calendarData
      ) * MINUTE_MS;
  }

  return {
    responsePauseMs: responseTarget.businessTime
      ? businessPauseMs
      : elapsedMs,

    resolutionPauseMs: resolutionTarget.businessTime
      ? businessPauseMs
      : elapsedMs,
  };
};