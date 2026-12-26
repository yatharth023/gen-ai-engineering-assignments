export const MS_PER_DAY = 1000 * 60 * 60 * 24;
export const MAX_PLAN_DAYS = 30;
export const MAX_HOURS_PER_DAY = 24;
export const MAX_GENERATED_PLAN_LENGTH = 50000;

export class ScheduleValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ScheduleValidationError";
    this.status = 400;
  }
}

/**
 * Normalize a valid date input to 00:00:00.000 UTC on the same calendar day.
 */
export function normalizeToUtcDay(value) {
  if (value === null || value === undefined || value === "") {
    throw new ScheduleValidationError("A valid study goal deadline is required");
  }

  const parsed = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ScheduleValidationError("Study goal deadline is not a valid date");
  }

  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
}

/**
 * Add whole UTC calendar days to a date and return the UTC midnight Date.
 */
export function addUtcDays(baseDate, offsetDays) {
  const start = normalizeToUtcDay(baseDate);
  return new Date(start.getTime() + offsetDays * MS_PER_DAY);
}

/**
 * Format a date as YYYY-MM-DD in UTC.
 */
export function formatUtcDate(value) {
  return normalizeToUtcDay(value).toISOString().split("T")[0];
}

/**
 * Calculate inclusive UTC calendar days from referenceDate (today) through
 * deadline, inclusive of both endpoints.
 *
 * - Deadline today => 1 day
 * - Deadline 4 UTC calendar days after today => 5 days
 */
export function calculateInclusiveUtcDays(deadline, referenceDate = new Date()) {
  const todayUtc = normalizeToUtcDay(referenceDate);
  const deadlineUtc = normalizeToUtcDay(deadline);
  const diffMs = deadlineUtc.getTime() - todayUtc.getTime();
  return Math.round(diffMs / MS_PER_DAY) + 1;
}

/**
 * Validate a study goal's deadline and daily study hours and compute
 * deterministic scheduling values before calling the LLM.
 */
export function calculateStudySchedule(goal, referenceDate = new Date()) {
  if (!goal || typeof goal !== "object") {
    throw new ScheduleValidationError("A valid study goal is required");
  }

  const deadlineUtc = normalizeToUtcDay(goal.deadline);
  const days = calculateInclusiveUtcDays(deadlineUtc, referenceDate);

  if (days <= 0) {
    throw new ScheduleValidationError("Study goal deadline has already passed");
  }

  if (days > MAX_PLAN_DAYS) {
    throw new ScheduleValidationError(
      `AI plans currently support up to ${MAX_PLAN_DAYS} inclusive calendar days`
    );
  }

  const hoursPerDay = goal.hoursPerDay;
  if (
    typeof hoursPerDay !== "number" ||
    !Number.isFinite(hoursPerDay) ||
    hoursPerDay <= 0
  ) {
    throw new ScheduleValidationError(
      "Hours per day must be a positive number"
    );
  }

  if (hoursPerDay > MAX_HOURS_PER_DAY) {
    throw new ScheduleValidationError(
      `Hours per day cannot exceed ${MAX_HOURS_PER_DAY}`
    );
  }

  // Round to 2 decimals solely to avoid IEEE-754 artifacts such as 0.30000000000000004
  const availableHours = Number((days * hoursPerDay).toFixed(2));

  return {
    days,
    hoursPerDay,
    availableHours,
    deadline: formatUtcDate(deadlineUtc),
    startDate: formatUtcDate(referenceDate),
  };
}

/**
 * Strict 24-character hex MongoDB ObjectId check.
 */
export function isValidObjectIdString(value) {
  return typeof value === "string" && /^[a-fA-F0-9]{24}$/.test(value.trim());
}
