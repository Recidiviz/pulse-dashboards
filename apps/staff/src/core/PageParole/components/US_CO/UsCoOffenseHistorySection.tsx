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

import { spacing } from "@recidiviz/design-system";
import { rem } from "polished";
import { ReactNode, useState } from "react";
import styled from "styled-components";

import type { ParoleBoardAnalytics } from "~@parole-board/common";
import {
  isParoleUnknownDate,
  PAROLE_UNKNOWN_TEXT,
  ParoleCase,
  ParoleOffense,
} from "~datatypes";
import { Button, Icon, IconSVG, palette } from "~design-system";

import {
  PAROLE_RECORD_CORNER_RADIUS,
  paroleClickableRecordStyles,
  ParoleFactLabel,
  ParoleFactStack,
  paroleRecordCardStyles,
  ParoleRecordHeader,
  ParoleRecordHeaderDetail,
  ParoleRecordHeading,
  ParoleSectionCard,
  ParoleSectionTitle,
  ParoleSmallFactValue,
  ParoleSubsection,
  ParoleSubsectionTitle,
} from "../ParoleCaseProfileStyles";
import {
  ParoleRecordModal,
  ParoleRecordModalNarrative,
} from "../ParoleRecordModal";
import { AlertBanner, formatDate, SectionStack } from "../shared";

const VICTIM_ALERT_COLOR = "#D97706";
const VICTIM_ALERT_BACKGROUND_COLOR = "rgba(217, 119, 6, 0.08)";
const VICTIM_ATTENDING_HEARING_ALERT_COLOR = palette.signal.warning;

const OffenseCard = styled.div`
  ${paroleRecordCardStyles}
  background-color: transparent;
`;

/** How many lines of the offense description show before it clips. */
const DESCRIPTION_PREVIEW_LINES = 3;

const ClampedDescription = styled(ParoleSmallFactValue)`
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: ${DESCRIPTION_PREVIEW_LINES};
  overflow: hidden;
`;

/** Gap between a button's text and its hover outline. */
const DESCRIPTION_BUTTON_INSET = `calc(${rem(spacing.sm)} + 1px)`;

/**
 * The clickable description. Negative margins pull its outline out around the
 * text, so the text stays aligned with the facts above it.
 */
const DescriptionButton = styled.button.attrs({ type: "button" })`
  ${paroleClickableRecordStyles}
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
  background: none;
  border: 1px solid transparent;
  border-radius: ${PAROLE_RECORD_CORNER_RADIUS};
  padding: ${rem(spacing.sm)};
  margin: calc(-1 * ${DESCRIPTION_BUTTON_INSET});
  width: calc(100% + 2 * ${DESCRIPTION_BUTTON_INSET});
`;

const OFFENSE_FACTS_SINGLE_ROW_MIN_WIDTH = rem(720);
const OffenseFactsContainer = styled.div`
  container-type: inline-size;
`;

const OffenseFactGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 1rem;
  row-gap: 0.75rem;

  @container (min-width: ${OFFENSE_FACTS_SINGLE_ROW_MIN_WIDTH}) {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
  }
`;

const OffenseFact = styled(ParoleFactStack)`
  min-width: 0;
`;

const formatOffenseDate = (date: string): string =>
  isParoleUnknownDate(date) ? PAROLE_UNKNOWN_TEXT : formatDate(date);

/**
 * Returns the label and value of each fact shown below an offense's heading.
 * The conviction and class felony are in the heading, not here.
 */
function offenseFacts(offense: ParoleOffense) {
  return [
    { label: "County", value: offense.county },
    { label: "Docket", value: offense.docket },
    { label: "Sentence", value: offense.sentence },
    {
      label: "Date of Offense",
      value: formatOffenseDate(offense.dateOfOffense),
    },
    {
      label: "Conviction Date",
      value: formatOffenseDate(offense.convictionDate),
    },
  ];
}

/**
 * An offense's heading, with the conviction on the left and the class felony
 * on the right, then its facts on one row when they fit, or in a three column
 * grid when they do not, then the description on its own line.
 *
 * @param offense - The offense to show.
 * @param description - The offense description, as the caller wants it drawn.
 */
function OffenseDetails({
  offense,
  description,
}: {
  offense: ParoleOffense;
  description: ReactNode;
}) {
  return (
    <>
      <ParoleRecordHeader>
        <ParoleRecordHeading>{offense.conviction}</ParoleRecordHeading>
        <ParoleRecordHeaderDetail>
          {offense.classFelony}
        </ParoleRecordHeaderDetail>
      </ParoleRecordHeader>
      <OffenseFactsContainer>
        <OffenseFactGrid>
          {offenseFacts(offense).map((fact) => (
            <OffenseFact key={fact.label}>
              <ParoleFactLabel>{fact.label}</ParoleFactLabel>
              <ParoleSmallFactValue>{fact.value}</ParoleSmallFactValue>
            </OffenseFact>
          ))}
        </OffenseFactGrid>
      </OffenseFactsContainer>
      {description}
    </>
  );
}

/**
 * One card per offense. A card shows the start of the offense description,
 * and a click on it opens the whole offense. A card with no description shows
 * only the heading and facts.
 *
 * @param offenses - The offenses to show, in order.
 * @param onSelectOffense - Called with the offense whose description was clicked.
 * @param id - The list's id, for a toggle that shows or hides it.
 */
function OffenseCardList({
  offenses,
  onSelectOffense,
  id,
}: {
  offenses: ReadonlyArray<ParoleOffense>;
  onSelectOffense: (offense: ParoleOffense) => void;
  id?: string;
}) {
  return (
    <SectionStack id={id}>
      {offenses.map((offense) => (
        <OffenseCard key={`${offense.docket}-${offense.conviction}`}>
          <OffenseDetails
            offense={offense}
            description={
              offense.offenseNarrative && (
                <DescriptionButton onClick={() => onSelectOffense(offense)}>
                  <ParoleFactLabel>
                    Brief Description of Offense
                  </ParoleFactLabel>
                  <ClampedDescription>
                    {offense.offenseNarrative}
                  </ClampedDescription>
                </DescriptionButton>
              )
            }
          />
        </OffenseCard>
      ))}
    </SectionStack>
  );
}

/** How many prior convictions show before the rest fold under a toggle. */
const VISIBLE_PRIOR_CONVICTIONS = 5;

// Referenced by the toggle's aria-controls so assistive tech can associate
// the toggle with the cards it reveals.
const MORE_PRIOR_CONVICTIONS_ID = "offense-history-more-prior-convictions";

/**
 * The first five prior convictions, then a toggle that shows the rest below
 * it. All of them keep the order given.
 *
 * @param caseDetail - The case whose prior convictions to show.
 * @param analytics - Reports each open and close of the toggle.
 * @param onSelectOffense - Called with the offense whose description was clicked.
 */
function PriorConvictionCards({
  caseDetail,
  analytics,
  onSelectOffense,
}: {
  caseDetail: ParoleCase;
  analytics: ParoleBoardAnalytics;
  onSelectOffense: (offense: ParoleOffense) => void;
}) {
  const [showMore, setShowMore] = useState(false);
  const { priorOffenses } = caseDetail.offenseHistory;
  const visiblePriors = priorOffenses.slice(0, VISIBLE_PRIOR_CONVICTIONS);
  const morePriors = priorOffenses.slice(VISIBLE_PRIOR_CONVICTIONS);

  return (
    <>
      <OffenseCardList
        offenses={visiblePriors}
        onSelectOffense={onSelectOffense}
      />
      {morePriors.length > 0 && (
        // The block wrapper keeps the button as wide as its label and on the
        // left. As a direct child of the subsection's flex column, it would
        // stretch to full width and center the label.
        <div>
          <Button
            kind="link"
            type="button"
            aria-expanded={showMore}
            aria-controls={MORE_PRIOR_CONVICTIONS_ID}
            onClick={() => {
              analytics.trackPbPriorConvictionsToggled({
                pseudonymizedId: caseDetail.pseudonymizedId,
                priorConvictionCount: morePriors.length,
                isExpanded: !showMore,
              });
              setShowMore(!showMore);
            }}
          >
            <Icon
              kind={IconSVG.Caret}
              width={10}
              rotate={showMore ? 180 : undefined}
              aria-hidden="true"
            />{" "}
            See More Prior Convictions ({morePriors.length})
          </Button>
        </div>
      )}
      {showMore && (
        <OffenseCardList
          id={MORE_PRIOR_CONVICTIONS_ID}
          offenses={morePriors}
          onSelectOffense={onSelectOffense}
        />
      )}
    </>
  );
}

/**
 * Colorado's Offense & Criminal History section.
 *
 * @param caseDetail - The case whose offenses to show.
 * @param analytics - Reports each open and close of the prior convictions
 *   toggle.
 */
export function UsCoOffenseHistorySection({
  caseDetail,
  analytics,
}: {
  caseDetail: ParoleCase;
  analytics: ParoleBoardAnalytics;
}) {
  const { offenseHistory } = caseDetail;
  const [selectedOffense, setSelectedOffense] = useState<
    ParoleOffense | undefined
  >(undefined);

  return (
    <ParoleSectionCard>
      <ParoleSectionTitle>Offense & Criminal History</ParoleSectionTitle>
      {offenseHistory.victimAttendingHearing && (
        <AlertBanner
          $color={VICTIM_ATTENDING_HEARING_ALERT_COLOR}
          $textColor={VICTIM_ATTENDING_HEARING_ALERT_COLOR}
          $fontWeight="600"
          $alignItems="center"
          $marginBottom="0"
        >
          <Icon
            kind={IconSVG.Alert}
            width={16}
            color={VICTIM_ATTENDING_HEARING_ALERT_COLOR}
            aria-hidden="true"
          />
          Scheduled Victim Attendance
        </AlertBanner>
      )}

      {offenseHistory.victimInvolved && (
        <AlertBanner
          $color={VICTIM_ALERT_COLOR}
          $backgroundColor={VICTIM_ALERT_BACKGROUND_COLOR}
          $textColor={VICTIM_ALERT_COLOR}
          $fontWeight="600"
          $alignItems="center"
          $marginBottom="0"
        >
          <Icon
            kind={IconSVG.Alert}
            width={16}
            color={VICTIM_ALERT_COLOR}
            aria-hidden="true"
          />
          Victim Enrolled
        </AlertBanner>
      )}

      <ParoleSubsection>
        <ParoleSubsectionTitle>Current Offenses</ParoleSubsectionTitle>
        <OffenseCardList
          offenses={offenseHistory.offenses}
          onSelectOffense={setSelectedOffense}
        />
      </ParoleSubsection>

      {offenseHistory.priorOffenses.length > 0 && (
        <ParoleSubsection>
          <ParoleSubsectionTitle>Prior Convictions</ParoleSubsectionTitle>
          <PriorConvictionCards
            caseDetail={caseDetail}
            analytics={analytics}
            onSelectOffense={setSelectedOffense}
          />
        </ParoleSubsection>
      )}

      <ParoleRecordModal
        isOpen={selectedOffense !== undefined}
        title="Offense Details"
        onRequestClose={() => setSelectedOffense(undefined)}
      >
        {selectedOffense && (
          <OffenseDetails
            offense={selectedOffense}
            description={
              <ParoleFactStack>
                <ParoleFactLabel>Brief Description of Offense</ParoleFactLabel>
                <ParoleRecordModalNarrative>
                  {selectedOffense.offenseNarrative}
                </ParoleRecordModalNarrative>
              </ParoleFactStack>
            }
          />
        )}
      </ParoleRecordModal>
    </ParoleSectionCard>
  );
}
