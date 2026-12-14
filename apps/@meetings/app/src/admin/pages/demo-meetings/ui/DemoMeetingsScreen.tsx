// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2026 Recidiviz, Inc.
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
// =============================================================================

import { format, subDays } from "date-fns";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import {
  FilterDropdown,
  type FilterOption,
} from "~@meetings/app/admin/ui/FilterDropdown";
import { Tabs } from "~@meetings/app/admin/ui/Tabs";
import { AdminLayout } from "~@meetings/app/admin/widgets/admin-sidebar";
import { trpc } from "~@meetings/app/shared/api";
import { useSetDocumentTitle } from "~@meetings/app/shared/lib/platform";
import { Button } from "~@meetings/app/shared/ui/Button";
import Loading from "~@meetings/app/shared/ui/Loading";
import Modal from "~@meetings/app/shared/ui/Modal";
import SearchBar from "~@meetings/app/shared/ui/SearchBar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableHeadRow,
  TableRow,
} from "~@meetings/app/shared/ui/Table.web";
import { Typography } from "~@meetings/app/shared/ui/Typography";
import type { AppRouter } from "~@meetings/trpc-types";

type DemoMeeting = Awaited<
  ReturnType<AppRouter["v1"]["demoMeetings"]["list"]>
>[number];

const HEADERS = ["Meeting with", "Created by", "Meeting type", "Date", ""];

const ALL = "all";
type Status = typeof ALL | "failed";

type DateRange = typeof ALL | "last7" | "last30" | "older30";

// Cleanup usually targets old meetings, so "Older than" sits beside the
// usual recent windows.
const DATE_RANGES: {
  value: DateRange;
  label: string;
  matches: (date: Date) => boolean;
}[] = [
  { value: ALL, label: "Any time", matches: () => true },
  {
    value: "last7",
    label: "Last 7 days",
    matches: (d) => d >= subDays(new Date(), 7),
  },
  {
    value: "last30",
    label: "Last 30 days",
    matches: (d) => d >= subDays(new Date(), 30),
  },
  {
    value: "older30",
    label: "Older than 30 days",
    matches: (d) => d < subDays(new Date(), 30),
  },
];

type Filters = {
  status: Status;
  creator: string;
  dateRange: DateRange;
  search: string;
};

const matchesFilters = (meeting: DemoMeeting, filters: Filters) =>
  (filters.status === ALL || meeting.processingFailed) &&
  (filters.creator === ALL || meeting.staffEmail === filters.creator) &&
  !!DATE_RANGES.find((r) => r.value === filters.dateRange)?.matches(
    meeting.startTime,
  ) &&
  [meeting.personName, meeting.id, meeting.staffEmail].some((field) =>
    field?.toLowerCase().includes(filters.search),
  );

const meetingCount = (count: number) =>
  `${count} ${count === 1 ? "meeting" : "meetings"}`;

export const DemoMeetingsScreen = () => {
  useSetDocumentTitle("Demo meetings");
  const [toDelete, setToDelete] = useState<DemoMeeting | null>(null);
  const [status, setStatus] = useState<Status>(ALL);
  const [createdBy, setCreatedBy] = useState<string>(ALL);
  const [dateRange, setDateRange] = useState<DateRange>(ALL);
  const [searchText, setSearchText] = useState("");

  const utils = trpc.useUtils();
  // The list stays out of the on-disk cache, and only a response fetched by
  // this screen is shown, so one account never sees another's cached list.
  const { data, isError, isFetchedAfterMount } =
    trpc.v1.demoMeetings.list.useQuery(undefined, {
      meta: { persist: false },
    });
  const deleteMeeting = trpc.v1.demoMeetings.delete.useMutation({
    onSuccess: () => {
      setToDelete(null);
      // The person lists and profiles show the deleted meeting too.
      utils.v1.demoMeetings.list.invalidate();
      utils.v1.client.invalidate();
      utils.v1.resident.invalidate();
    },
  });

  const closeDialog = () => {
    if (deleteMeeting.isPending) return;
    deleteMeeting.reset();
    setToDelete(null);
  };

  const renderEmpty = (message: string) => (
    <View className="items-center rounded-lg border border-subtle px-4 py-10">
      <Typography variant="body-s-regular" className="!text-tertiary">
        {message}
      </Typography>
    </View>
  );

  const renderTable = (meetings: DemoMeeting[]) => (
    <Table>
      <TableHead>
        <TableHeadRow>
          {HEADERS.map((header) => (
            <TableHeadCell key={header} className="first:!pl-5 last:!pr-5">
              {header}
            </TableHeadCell>
          ))}
        </TableHeadRow>
      </TableHead>
      <TableBody>
        {meetings.map((meeting) => (
          <TableRow key={meeting.id} className="hover:!cursor-default">
            <TableCell>
              <View className="gap-0.5 py-2">
                <Typography variant="body-s-medium">
                  {meeting.personName ?? "Unknown"}
                </Typography>
                <Typography
                  variant="caption-s-regular"
                  className="font-mono !text-tertiary"
                  numberOfLines={1}
                >
                  {meeting.id}
                </Typography>
                {meeting.processingFailed && (
                  <Typography
                    variant="caption-s-medium"
                    className="!text-attention"
                  >
                    Processing failed
                  </Typography>
                )}
              </View>
            </TableCell>
            <TableCell>{meeting.staffEmail}</TableCell>
            <TableCell>{meeting.meetingType ?? "—"}</TableCell>
            <TableCell>
              {format(meeting.startTime, "MMM d, yyyy h:mm a")}
            </TableCell>
            <TableCell>
              <Button
                variant="tertiary"
                className="self-end"
                onPress={() => setToDelete(meeting)}
              >
                Delete
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  const renderMeetings = () => {
    if (isError) {
      return (
        <Typography variant="body-s-regular" className="!text-attention">
          Demo meetings couldn't load. Try again in a moment.
        </Typography>
      );
    }
    if (!isFetchedAfterMount || !data) {
      return <Loading message="Loading demo meetings…" />;
    }
    if (data.length === 0) {
      return renderEmpty("There are no US_DEMO meetings to delete.");
    }
    const creators = [...new Set(data.map((m) => m.staffEmail))].sort();
    // Falls back to Anyone once a creator's last meeting is deleted.
    const creator = creators.includes(createdBy) ? createdBy : ALL;
    const search = searchText.trim().toLowerCase();
    const filters = { status, creator, dateRange, search };
    const shown = data.filter((m) => matchesFilters(m, filters));
    // Each tab and option counts what the list would show after picking it,
    // with the other filters kept.
    const countWith = (change: Partial<Filters>) =>
      data.filter((m) => matchesFilters(m, { ...filters, ...change })).length;
    const createdByOptions: FilterOption<string>[] = [ALL, ...creators].map(
      (email) => ({
        value: email,
        label: email === ALL ? "Anyone" : email,
        subtitle: meetingCount(countWith({ creator: email })),
      }),
    );
    const dateOptions: FilterOption<DateRange>[] = DATE_RANGES.map(
      ({ value, label }) => ({
        value,
        label,
        subtitle: meetingCount(countWith({ dateRange: value })),
      }),
    );
    return (
      <View className="gap-3">
        <Tabs
          value={status}
          onChange={setStatus}
          tabs={[
            { value: ALL, label: "All", count: countWith({ status: ALL }) },
            {
              value: "failed",
              label: "Processing failed",
              count: countWith({ status: "failed" }),
            },
          ]}
        />
        {/* z-20 keeps an open filter menu above the table. */}
        <View className="relative z-20 flex-row flex-wrap items-center gap-x-6 gap-y-2">
          <FilterDropdown
            label="Created by"
            options={createdByOptions}
            value={creator}
            onChange={setCreatedBy}
          />
          <FilterDropdown
            label="Meeting date"
            options={dateOptions}
            value={dateRange}
            onChange={setDateRange}
          />
          <View className="ml-auto w-[300px]">
            <SearchBar
              value={searchText}
              placeholder="Name, meeting id or staff email"
              onChange={setSearchText}
              onExit={() => setSearchText("")}
            />
          </View>
        </View>
        {shown.length === 0
          ? renderEmpty("No demo meetings match these filters.")
          : renderTable(shown)}
        <Typography variant="caption-s-regular" className="!text-tertiary">
          {meetingCount(shown.length)}
        </Typography>
      </View>
    );
  };

  return (
    <AdminLayout active="AdminDemoMeetings">
      <ScrollView contentContainerClassName="gap-6">
        <View className="gap-1">
          <Typography variant="heading-3" className="font-libre-baskerville">
            Demo meetings
          </Typography>
          <Typography variant="body-s-regular">
            Every US_DEMO meeting except the built-in samples. Delete the ones
            you don't want to show up in future demos.
          </Typography>
        </View>
        {renderMeetings()}
      </ScrollView>
      {toDelete && (
        <Modal
          visible
          transparent
          containerClassName="max-w-[520px] gap-3 p-6"
          onClickOutside={closeDialog}
        >
          <Modal.Title>Delete this demo meeting?</Modal.Title>
          <Modal.Body>
            {`The ${format(toDelete.startTime, "MMM d, yyyy")} meeting with ${toDelete.personName ?? "this person"}, created by ${toDelete.staffEmail}, will be deleted for good, along with its recording, transcript and notes.`}
          </Modal.Body>
          {deleteMeeting.error && (
            <Modal.Body className="!text-attention">
              {`Couldn't delete the meeting: ${deleteMeeting.error.message}`}
            </Modal.Body>
          )}
          <Modal.Actions className="pt-3">
            <Button variant="secondary" onPress={closeDialog}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              loading={deleteMeeting.isPending}
              onPress={() => deleteMeeting.mutate({ meetingId: toDelete.id })}
            >
              Delete meeting
            </Button>
          </Modal.Actions>
        </Modal>
      )}
    </AdminLayout>
  );
};
