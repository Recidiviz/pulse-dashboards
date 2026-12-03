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

import { rem } from "polished";
import styled from "styled-components";

import { formatIsoDate, SyncedLabel } from "~@time-calculation/common";
import { palette, spacing, typography } from "~design-system";

import { UsNvResidentDetail } from "../types";
import { CurrentSentences } from "./CurrentSentences";
import { ReleaseDatesCard } from "./ReleaseDatesCard";

const Header = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(12)};
  justify-content: space-between;
  margin-bottom: ${rem(18)};
`;

// The sidebar's resident name is the page's h1.
const Title = styled.h2`
  ${typography.Sans24}

  color: ${palette.pine1};
  margin: 0;
`;

const Note = styled.div`
  ${typography.Sans14}

  border: 1px dashed ${palette.slate30};
  border-radius: ${rem(8)};
  color: ${palette.slate70};
  padding: ${rem(spacing.md)};
`;

const Muted = styled.p`
  ${typography.Sans14}

  color: ${palette.slate70};
  margin: 0 0 ${rem(12)};
`;

const ErrorRegion = styled.div`
  ${typography.Sans14}

  border: 2px solid ${palette.signal.error};
  border-radius: ${rem(8)};
  color: ${palette.pine1};
  margin-bottom: ${rem(20)};
  padding: ${rem(spacing.md)} ${rem(18)};
`;

const ErrorTitle = styled.h3`
  ${typography.Sans16}

  margin: 0;
`;

function CalculationErrors({ errors }: { errors: string[] }) {
  return (
    <ErrorRegion role="region" aria-label="Calculation error">
      <ErrorTitle>
        {errors.length === 1
          ? "1 error in the sentence calculation"
          : `${errors.length} errors in the sentence calculation`}
      </ErrorTitle>
      <Muted>
        SB 413 dates can’t be calculated until these are fixed in OSM.
      </Muted>
      <ol>
        {errors.map((error) => (
          <li key={error}>{error}</li>
        ))}
      </ol>
    </ErrorRegion>
  );
}

function ResidentDates({ resident }: { resident: UsNvResidentDetail }) {
  if (resident.calculationStatus === "NOT_APPLICABLE") {
    return (
      <Note role="note">
        This person is a safekeeper, held for the {resident.safekeepingAgency}.
        That jurisdiction calculates the sentence and release dates, so there is
        no NDOC sentence data.
      </Note>
    );
  }

  if (resident.calculationStatus === "NOT_YET_CALCULATED") {
    return <Note>No sentences recorded yet.</Note>;
  }

  return (
    <>
      {resident.calculationErrors.length > 0 && (
        <CalculationErrors errors={resident.calculationErrors} />
      )}
      {resident.isServingUnderSb413 && (
        <Muted>
          This person is already serving under SB 413, so only SB 413 dates
          apply.
        </Muted>
      )}
      <ReleaseDatesCard
        currentLawDates={resident.preSb413Dates}
        sb413Dates={resident.sb413Dates}
        whenCalculatedDate={resident.sb413CalculatedDate}
      />
    </>
  );
}

/**
 * The resident page's main column. It shows when OSM last synced, the
 * resident's pre-SB 413 and SB 413 dates side by side, and their current
 * sentences. A safekeeper, or a resident with no sentences recorded yet, has
 * no dates, so the column says that in their place.
 */
export function ResidentDatesSection({
  resident,
  lastSyncedDate,
}: {
  resident: UsNvResidentDetail;
  lastSyncedDate: string;
}) {
  return (
    <section>
      <Header>
        <Title>Sentence Management</Title>
        <SyncedLabel>
          OSM data last synced {formatIsoDate(lastSyncedDate)}
        </SyncedLabel>
      </Header>
      <ResidentDates resident={resident} />
      {resident.sentences.length > 0 && (
        <CurrentSentences
          sentences={resident.sentences}
          aggregates={resident.aggregates}
        />
      )}
    </section>
  );
}
