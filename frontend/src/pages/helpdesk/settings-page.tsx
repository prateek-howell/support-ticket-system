import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import {
  EmptyState,
  PageHeading,
  PriorityBadge,
  SectionHeading,
} from "@/components/helpdesk/common";

import { useHelpdesk } from "@/lib/helpdesk-context";
import type {
  Priority,
  SlaPolicy,
  BusinessCalendarWorkingDay,
  BusinessCalendarHoliday,
} from "@/lib/helpdesk";

import { priorities, isSystemAdministrator } from "./constants";

type ScheduleEntry = Omit<BusinessCalendarWorkingDay, "id" | "calendar_id">;

type DurationParts = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
};

function durationToParts(totalSeconds: number): DurationParts {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds || 0));

  return {
    days: Math.floor(safeSeconds / 86400),
    hours: Math.floor((safeSeconds % 86400) / 3600),
    minutes: Math.floor((safeSeconds % 3600) / 60),
    seconds: safeSeconds % 60,
  };
}

function durationPartsToSeconds(parts: DurationParts): number {
  return parts.days * 86400 + parts.hours * 3600 + parts.minutes * 60 + parts.seconds;
}

const weekdays = [
  { day: 1, label: "Monday", occurrence: null },
  { day: 2, label: "Tuesday", occurrence: null },
  { day: 3, label: "Wednesday", occurrence: null },
  { day: 4, label: "Thursday", occurrence: null },
  { day: 5, label: "Friday", occurrence: null },
];

const saturdayEntries = [1, 2, 3, 4, 5].map((occurrence) => ({
  day: 6,
  label: `Saturday (${occurrence}${["st", "nd", "rd", "th", "th"][occurrence - 1]})`,
  occurrence,
}));

const sundayEntry = {
  day: 7,
  label: "Sunday",
  occurrence: null,
};

function defaultScheduleEntry(day: number, occurrence: number | null): ScheduleEntry {
  const isWorkingDay =
    day >= 1 && day <= 5 ? true : day === 6 ? [1, 3, 5].includes(occurrence ?? 0) : false;

  return {
    day_of_week: day,
    occurrence_in_month: occurrence,
    is_working_day: isWorkingDay,
    start_time: isWorkingDay ? "10:00" : null,
    end_time: isWorkingDay ? "18:30" : null,
  };
}

function normalizeSchedule(records: BusinessCalendarWorkingDay[]): ScheduleEntry[] {
  const expected = [...weekdays, ...saturdayEntries, sundayEntry];

  return expected.map(({ day, occurrence }) => {
    const existing = records.find(
      (item) => item.day_of_week === day && item.occurrence_in_month === occurrence,
    );

    if (!existing) {
      return defaultScheduleEntry(day, occurrence);
    }

    return {
      day_of_week: existing.day_of_week,
      occurrence_in_month: existing.occurrence_in_month,
      is_working_day: existing.is_working_day,
      start_time: existing.start_time?.slice(0, 5) ?? null,
      end_time: existing.end_time?.slice(0, 5) ?? null,
    };
  });
}

export function SettingsPage() {
  const {
    currentUser,
    slaPolicies,
    updateSla,
    saveSla,
    responseSlaWarningSeconds,
    resolutionSlaWarningSeconds,
    responseSlaBreachNotificationsEnabled,
    resolutionSlaBreachNotificationsEnabled,
    updateSlaNotificationSettings,
    saveSlaNotificationSettings,
    businessCalendar,
    businessCalendarWorkingDays,
    businessCalendarHolidays,
    businessCalendarLoading,
    saveBusinessCalendarSettings,
    saveBusinessCalendarWorkingDays,
    addBusinessCalendarHoliday,
    updateBusinessCalendarHoliday,
    deleteBusinessCalendarHoliday,
  } = useHelpdesk();

  const [calendarName, setCalendarName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");

  const [schedule, setSchedule] = useState<ScheduleEntry[]>([]);

  const [calendarSaving, setCalendarSaving] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);

  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayDescription, setHolidayDescription] = useState("");
  const [holidayRecurring, setHolidayRecurring] = useState(false);
  const [editingHolidayId, setEditingHolidayId] = useState<number | null>(null);
  const [holidaySaving, setHolidaySaving] = useState(false);

  const [calendarMessage, setCalendarMessage] = useState("");
  const [calendarError, setCalendarError] = useState("");

  useEffect(() => {
    if (!businessCalendar) return;

    setCalendarName(businessCalendar.name);
    setTimezone(businessCalendar.timezone);
  }, [businessCalendar]);

  useEffect(() => {
    if (!businessCalendarLoading) {
      setSchedule(normalizeSchedule(businessCalendarWorkingDays));
    }
  }, [businessCalendarWorkingDays, businessCalendarLoading]);

  function showCalendarError(error: unknown) {
    setCalendarError(error instanceof Error ? error.message : "An unexpected error occurred.");
    setCalendarMessage("");
  }

  function clearCalendarMessages() {
    setCalendarError("");
    setCalendarMessage("");
  }

  async function handleSaveSla(priority: Priority, policy: SlaPolicy) {
    if (!policy.response.trim() || !policy.resolution.trim()) {
      return;
    }

    try {
      await saveSla(priority, policy);
      console.log(`${priority} SLA policy saved successfully.`);
    } catch (error) {
      console.error(`Failed to save ${priority} SLA policy:`, error);
    }
  }

  async function handleSaveSlaNotificationSettings(
    patch: Parameters<typeof saveSlaNotificationSettings>[0],
  ) {
    try {
      await saveSlaNotificationSettings(patch);
      console.log("SLA notification settings saved successfully.");
    } catch (error) {
      console.error("Failed to save SLA notification settings:", error);
    }
  }

  async function handleSaveCalendarSettings() {
    clearCalendarMessages();
    setCalendarSaving(true);

    try {
      await saveBusinessCalendarSettings(calendarName, timezone);
      setCalendarMessage("Calendar settings saved successfully.");
    } catch (error) {
      showCalendarError(error);
    } finally {
      setCalendarSaving(false);
    }
  }

  function updateScheduleEntry(
    day: number,
    occurrence: number | null,
    patch: Partial<ScheduleEntry>,
  ) {
    setSchedule((current) =>
      current.map((entry) =>
        entry.day_of_week === day && entry.occurrence_in_month === occurrence
          ? { ...entry, ...patch }
          : entry,
      ),
    );
  }

  async function handleSaveSchedule() {
    clearCalendarMessages();
    setScheduleSaving(true);

    try {
      await saveBusinessCalendarWorkingDays(schedule);
      setCalendarMessage("Working-day schedule saved successfully.");
    } catch (error) {
      showCalendarError(error);
    } finally {
      setScheduleSaving(false);
    }
  }

  function resetHolidayForm() {
    setHolidayName("");
    setHolidayDate("");
    setHolidayDescription("");
    setHolidayRecurring(false);
    setEditingHolidayId(null);
  }

  function editHoliday(holiday: BusinessCalendarHoliday) {
    setEditingHolidayId(holiday.id);
    setHolidayName(holiday.holiday_name);
    setHolidayDate(holiday.holiday_date.slice(0, 10));
    setHolidayDescription(holiday.description || "");
    setHolidayRecurring(holiday.is_recurring);
    clearCalendarMessages();
  }

  async function handleSaveHoliday() {
    clearCalendarMessages();

    if (!holidayName.trim() || !holidayDate) {
      setCalendarError("Please enter a holiday name and date.");
      return;
    }

    setHolidaySaving(true);

    const payload = {
      holiday_name: holidayName.trim(),
      holiday_date: holidayDate,
      description: holidayDescription.trim() || null,
      is_recurring: holidayRecurring,
    };

    try {
      if (editingHolidayId !== null) {
        await updateBusinessCalendarHoliday(editingHolidayId, payload);
        setCalendarMessage("Holiday updated successfully.");
      } else {
        await addBusinessCalendarHoliday(payload);
        setCalendarMessage("Holiday added successfully.");
      }

      resetHolidayForm();
    } catch (error) {
      showCalendarError(error);
    } finally {
      setHolidaySaving(false);
    }
  }

  async function handleDeleteHoliday(id: number) {
    if (!window.confirm("Are you sure you want to delete this holiday?")) {
      return;
    }

    clearCalendarMessages();

    try {
      await deleteBusinessCalendarHoliday(id);
      setCalendarMessage("Holiday deleted successfully.");

      if (editingHolidayId === id) {
        resetHolidayForm();
      }
    } catch (error) {
      showCalendarError(error);
    }
  }

  function renderScheduleRow(day: number, label: string, occurrence: number | null) {
    const entry = schedule.find(
      (item) => item.day_of_week === day && item.occurrence_in_month === occurrence,
    );

    if (!entry) return null;

    return (
      <TableRow key={`${day}-${occurrence ?? "all"}`}>
        <TableCell className="font-medium pl-4">{label}</TableCell>

        <TableCell>
          <Switch
            checked={entry.is_working_day}
            aria-label={`${label} is a working day`}
            onCheckedChange={(checked) =>
              updateScheduleEntry(day, occurrence, {
                is_working_day: checked,
                start_time: checked ? entry.start_time || "10:00" : null,
                end_time: checked ? entry.end_time || "18:30" : null,
              })
            }
          />
        </TableCell>

        <TableCell>
          {entry.is_working_day ? (
            <Input
              type="time"
              aria-label={`${label} start time`}
              value={entry.start_time || "10:00"}
              onChange={(event) =>
                updateScheduleEntry(day, occurrence, {
                  start_time: event.target.value,
                })
              }
            />
          ) : (
            <span className="text-sm text-muted-foreground">Non-working day</span>
          )}
        </TableCell>

        <TableCell>
          {entry.is_working_day ? (
            <Input
              type="time"
              aria-label={`${label} end time`}
              value={entry.end_time || "18:30"}
              onChange={(event) =>
                updateScheduleEntry(day, occurrence, {
                  end_time: event.target.value,
                })
              }
            />
          ) : (
            <span className="text-sm text-muted-foreground">—</span>
          )}
        </TableCell>
      </TableRow>
    );
  }

  if (!isSystemAdministrator(currentUser.role)) {
    return (
      <EmptyState
        title="Settings"
        detail="Choose the system administrator demo profile to manage service desk settings."
      />
    );
  }

  return (
    <div className="space-y-8">
      <PageHeading
        eyebrow="Administration"
        title="Service desk settings"
        description="Manage service levels, business calendar, workflow reminders, and notification preferences."
      />

      {/* SERVICE LEVEL TARGETS */}

      <section>
        <SectionHeading
          title="Service-level targets"
          detail="Response and resolution targets by priority. Changes are saved to the database."
        />

        <div className="overflow-x-auto border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60">
                <TableHead className="pl-4">Priority</TableHead>
                <TableHead>First response</TableHead>
                <TableHead>Resolution</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {priorities.map((priority) => {
                const policy = slaPolicies[priority];

                return (
                  <TableRow key={priority}>
                    <TableCell className="pl-4">
                      <PriorityBadge priority={priority} />
                    </TableCell>

                    <TableCell>
                      <Input
                        aria-label={`${priority} first response target`}
                        value={policy.response}
                        onChange={(event) =>
                          updateSla(priority, {
                            ...policy,
                            response: event.target.value,
                          })
                        }
                        onBlur={() => handleSaveSla(priority, policy)}
                      />
                    </TableCell>

                    <TableCell>
                      <Input
                        aria-label={`${priority} resolution target`}
                        value={policy.resolution}
                        onChange={(event) =>
                          updateSla(priority, {
                            ...policy,
                            resolution: event.target.value,
                          })
                        }
                        onBlur={() => handleSaveSla(priority, policy)}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* BUSINESS CALENDAR */}

      <section className="space-y-5">
        <SectionHeading
          title="Business Calendar"
          detail="Configure working hours, weekly working days, and holidays used for business-time SLA calculations."
        />

        {businessCalendarLoading ? (
          <p className="text-sm text-muted-foreground">Loading Business Calendar...</p>
        ) : (
          <>
            {/* CALENDAR SETTINGS */}

            <div className="grid gap-4 border border-border bg-card p-5 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="calendar-name">Calendar name</Label>
                <Input
                  id="calendar-name"
                  value={calendarName}
                  onChange={(event) => setCalendarName(event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="calendar-timezone">Timezone</Label>
                <Input
                  id="calendar-timezone"
                  value={timezone}
                  onChange={(event) => setTimezone(event.target.value)}
                  placeholder="Asia/Kolkata"
                />
                <p className="text-xs text-muted-foreground">
                  Use a valid IANA timezone, such as Asia/Kolkata.
                </p>
              </div>

              <div className="md:col-span-2">
                <button
                  type="button"
                  disabled={calendarSaving || !calendarName.trim() || !timezone.trim()}
                  onClick={handleSaveCalendarSettings}
                  className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                >
                  {calendarSaving ? "Saving..." : "Save calendar settings"}
                </button>
              </div>
            </div>

            {/* WORKING-DAY SCHEDULE */}

            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Weekly working schedule</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Configure the working days and their daily start and end times.
                </p>
              </div>

              <div className="overflow-x-auto border border-border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/60">
                      <TableHead className="pl-4">Day</TableHead>
                      <TableHead>Working day</TableHead>
                      <TableHead>Start time</TableHead>
                      <TableHead>End time</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {weekdays.map(({ day, label }) => renderScheduleRow(day, label, null))}

                    {saturdayEntries.map(({ day, label, occurrence }) =>
                      renderScheduleRow(day, label, occurrence),
                    )}

                    {renderScheduleRow(7, "Sunday", null)}
                  </TableBody>
                </Table>
              </div>

              <button
                type="button"
                disabled={scheduleSaving || schedule.length !== 11}
                onClick={handleSaveSchedule}
                className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
              >
                {scheduleSaving ? "Saving schedule..." : "Save working schedule"}
              </button>
            </div>

            {/* HOLIDAYS */}

            <div className="space-y-4 border-t border-border pt-5">
              <div>
                <h3 className="text-sm font-semibold">Holidays</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Add holidays to exclude them from business-time SLA calculations.
                </p>
              </div>

              <div className="grid gap-4 border border-border bg-card p-5 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="holiday-name">Holiday name</Label>
                  <Input
                    id="holiday-name"
                    value={holidayName}
                    onChange={(event) => setHolidayName(event.target.value)}
                    placeholder="Republic Day"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="holiday-date">Holiday date</Label>
                  <Input
                    id="holiday-date"
                    type="date"
                    value={holidayDate}
                    onChange={(event) => setHolidayDate(event.target.value)}
                  />
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="holiday-description">Description (optional)</Label>
                  <Input
                    id="holiday-description"
                    value={holidayDescription}
                    onChange={(event) => setHolidayDescription(event.target.value)}
                    placeholder="Description of the holiday"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 md:col-span-2">
                  <div>
                    <p className="text-sm font-medium">Recurring holiday</p>
                    <p className="text-xs text-muted-foreground">
                      Repeat this holiday every year on the same month and day.
                    </p>
                  </div>

                  <Switch
                    checked={holidayRecurring}
                    onCheckedChange={setHolidayRecurring}
                    aria-label="Recurring holiday"
                  />
                </div>

                <div className="flex flex-wrap gap-2 md:col-span-2">
                  <button
                    type="button"
                    disabled={holidaySaving || !holidayName.trim() || !holidayDate}
                    onClick={handleSaveHoliday}
                    className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                  >
                    {holidaySaving
                      ? "Saving..."
                      : editingHolidayId !== null
                        ? "Update holiday"
                        : "Add holiday"}
                  </button>

                  {editingHolidayId !== null && (
                    <button
                      type="button"
                      onClick={resetHolidayForm}
                      className="rounded-md border border-border px-4 py-2 text-sm"
                    >
                      Cancel editing
                    </button>
                  )}
                </div>
              </div>

              {/* HOLIDAY LIST */}

              <div className="overflow-x-auto border border-border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/60">
                      <TableHead className="pl-4">Holiday</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Recurrence</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {businessCalendarHolidays.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-8 text-center text-sm text-muted-foreground"
                        >
                          No holidays have been configured.
                        </TableCell>
                      </TableRow>
                    ) : (
                      businessCalendarHolidays.map((holiday) => (
                        <TableRow key={holiday.id}>
                          <TableCell className="pl-4 font-medium">{holiday.holiday_name}</TableCell>

                          <TableCell>{holiday.holiday_date.slice(0, 10)}</TableCell>

                          <TableCell>{holiday.is_recurring ? "Yearly" : "One-time"}</TableCell>

                          <TableCell>{holiday.description || "—"}</TableCell>

                          <TableCell>
                            <div className="flex gap-3">
                              <button
                                type="button"
                                onClick={() => editHoliday(holiday)}
                                className="text-sm font-medium text-primary hover:underline"
                              >
                                Edit
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteHoliday(holiday.id)}
                                className="text-sm font-medium text-destructive hover:underline"
                              >
                                Delete
                              </button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        )}

        {calendarError && (
          <p role="alert" className="text-sm text-destructive">
            {calendarError}
          </p>
        )}

        {calendarMessage && (
          <p role="status" className="text-sm text-green-600">
            {calendarMessage}
          </p>
        )}
      </section>

      {/* SLA NOTIFICATION SETTINGS */}

      <section className="space-y-5">
        <SectionHeading
          title="SLA notification settings"
          detail="Configure approaching-deadline warnings and breach notifications independently for response and resolution SLAs."
        />

        {/* APPROACHING DEADLINE WARNINGS */}

        <div className="grid gap-6 lg:grid-cols-2">
          {/* RESPONSE SLA WARNINGS */}

          <div className="space-y-4 border border-border bg-card p-5">
            <div>
              <h3 className="text-sm font-semibold">Response SLA approaching warnings</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Configure how long before the first-response deadline users are notified.
              </p>
            </div>

            {priorities.map((priority) => {
              const parts = durationToParts(responseSlaWarningSeconds[priority]);

              return (
                <div
                  key={`response-${priority}`}
                  className="space-y-2 border-b border-border pb-4 last:border-0"
                >
                  <Label>{priority}</Label>

                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        ["days", "Days", 9999],
                        ["hours", "Hours", 23],
                        ["minutes", "Minutes", 59],
                        ["seconds", "Seconds", 59],
                      ] as const
                    ).map(([unit, label, max]) => (
                      <div key={unit} className="space-y-1">
                        <Label
                          htmlFor={`response-${priority}-${unit}`}
                          className="text-xs text-muted-foreground"
                        >
                          {label}
                        </Label>

                        <Input
                          id={`response-${priority}-${unit}`}
                          type="number"
                          min="0"
                          max={max}
                          step="1"
                          value={parts[unit]}
                          onChange={(event) => {
                            const rawValue = event.target.value;
                            const parsed = Number(rawValue);

                            if (
                              rawValue === "" ||
                              !Number.isInteger(parsed) ||
                              parsed < 0 ||
                              parsed > max
                            ) {
                              return;
                            }

                            const updatedParts = {
                              ...parts,
                              [unit]: parsed,
                            };

                            updateSlaNotificationSettings({
                              responseSlaWarningSeconds: {
                                ...responseSlaWarningSeconds,
                                [priority]: durationPartsToSeconds(updatedParts),
                              },
                            });
                          }}
                          onBlur={() => {
                            const totalSeconds = responseSlaWarningSeconds[priority];

                            if (Number.isInteger(totalSeconds) && totalSeconds > 0) {
                              void handleSaveSlaNotificationSettings({
                                responseSlaWarningSeconds: {
                                  ...responseSlaWarningSeconds,
                                },
                              });
                            }
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* RESOLUTION SLA WARNINGS */}

          <div className="space-y-4 border border-border bg-card p-5">
            <div>
              <h3 className="text-sm font-semibold">Resolution SLA approaching warnings</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Configure how long before the resolution deadline users are notified.
              </p>
            </div>

            {priorities.map((priority) => {
              const parts = durationToParts(resolutionSlaWarningSeconds[priority]);

              return (
                <div
                  key={`resolution-${priority}`}
                  className="space-y-2 border-b border-border pb-4 last:border-0"
                >
                  <Label>{priority}</Label>

                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        ["days", "Days", 9999],
                        ["hours", "Hours", 23],
                        ["minutes", "Minutes", 59],
                        ["seconds", "Seconds", 59],
                      ] as const
                    ).map(([unit, label, max]) => (
                      <div key={unit} className="space-y-1">
                        <Label
                          htmlFor={`resolution-${priority}-${unit}`}
                          className="text-xs text-muted-foreground"
                        >
                          {label}
                        </Label>

                        <Input
                          id={`resolution-${priority}-${unit}`}
                          type="number"
                          min="0"
                          max={max}
                          step="1"
                          value={parts[unit]}
                          onChange={(event) => {
                            const rawValue = event.target.value;
                            const parsed = Number(rawValue);

                            if (
                              rawValue === "" ||
                              !Number.isInteger(parsed) ||
                              parsed < 0 ||
                              parsed > max
                            ) {
                              return;
                            }

                            const updatedParts = {
                              ...parts,
                              [unit]: parsed,
                            };

                            updateSlaNotificationSettings({
                              resolutionSlaWarningSeconds: {
                                ...resolutionSlaWarningSeconds,
                                [priority]: durationPartsToSeconds(updatedParts),
                              },
                            });
                          }}
                          onBlur={() => {
                            const totalSeconds = resolutionSlaWarningSeconds[priority];

                            if (Number.isInteger(totalSeconds) && totalSeconds > 0) {
                              void handleSaveSlaNotificationSettings({
                                resolutionSlaWarningSeconds: {
                                  ...resolutionSlaWarningSeconds,
                                },
                              });
                            }
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* BREACH NOTIFICATIONS */}

        <div className="space-y-5 border border-border bg-card p-5">
          <div>
            <h3 className="text-sm font-semibold">SLA breach notifications</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Enable or disable notifications when an SLA deadline is exceeded.
            </p>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Response SLA breach notification</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Notify responsible users immediately after a response SLA breach.
              </p>
            </div>

            <Switch
              aria-label="Response SLA breach notifications"
              checked={responseSlaBreachNotificationsEnabled}
              onCheckedChange={(checked) => {
                updateSlaNotificationSettings({
                  responseSlaBreachNotificationsEnabled: checked,
                });

                void handleSaveSlaNotificationSettings({
                  responseSlaBreachNotificationsEnabled: checked,
                });
              }}
            />
          </div>

          <div className="border-t border-border pt-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Resolution SLA breach notification</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Notify responsible users immediately after a resolution SLA breach.
                </p>
              </div>

              <Switch
                aria-label="Resolution SLA breach notifications"
                checked={resolutionSlaBreachNotificationsEnabled}
                onCheckedChange={(checked) => {
                  updateSlaNotificationSettings({
                    resolutionSlaBreachNotificationsEnabled: checked,
                  });

                  void handleSaveSlaNotificationSettings({
                    resolutionSlaBreachNotificationsEnabled: checked,
                  });
                }}
              />
            </div>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Notifications are sent to the responsible Support Agent and Manager for the ticket's team.
        </p>
      </section>
    </div>
  );
}
