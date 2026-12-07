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

import { format } from "date-fns";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { AdminLayout } from "~@meetings/app/admin/widgets/admin-sidebar";
import { trpc } from "~@meetings/app/shared/api";
import { useSetDocumentTitle } from "~@meetings/app/shared/lib/platform";
import { Button } from "~@meetings/app/shared/ui/Button";
import Loading from "~@meetings/app/shared/ui/Loading";
import Modal from "~@meetings/app/shared/ui/Modal";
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

export const DemoMeetingsScreen = () => {
  useSetDocumentTitle("Demo meetings");
  const [toDelete, setToDelete] = useState<DemoMeeting | null>(null);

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
      return (
        <View className="items-center rounded-lg border border-subtle px-4 py-10">
          <Typography variant="body-s-regular" className="!text-tertiary">
            There are no US_DEMO meetings to delete.
          </Typography>
        </View>
      );
    }
    return (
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
          {data.map((meeting) => (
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
