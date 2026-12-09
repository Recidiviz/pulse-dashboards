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

import { useState } from "react";

import { formatFullName, formatIsoDate } from "~@time-calculation/common";
import {
  BannerSlot,
  DisclosureBody,
  DisclosureButton,
  DisclosureSection,
  EmphasizedFactValue,
  Fact,
  FactCaption,
  FactLabel,
  FactList,
  FactValue,
  FullWidthHr,
  Hr,
  IdentityBlock,
  IdentityDetail,
  IdentityDetails,
  InfoCard,
  InfoCardBody,
  PersonName,
  SectionStack,
  SidebarBanner,
} from "~@time-calculation/common";
import { Icon, IconSVG } from "~design-system";

import { UsAzLabeledValue, UsAzResidentDetail } from "../types";
import { formatReleaseType, RELEASE_STATUS_LABELS } from "../utils/formatting";

/** A card fact. Emphasized when it is something TCU has to act on. */
type CardFact = UsAzLabeledValue & { isEmphasized?: boolean };

/**
 * Facts stacked down the card, each label above its value.
 *
 * @param facts The rows, in the order they render.
 */
function Facts({ facts }: { facts: CardFact[] }) {
  return (
    <FactList>
      {facts.map((fact) => (
        <Fact key={fact.label}>
          <FactLabel>{fact.label}</FactLabel>
          <FactValue $isEmphasized={fact.isEmphasized}>{fact.value}</FactValue>
        </Fact>
      ))}
    </FactList>
  );
}

/**
 * A band at the foot of the card that opens to show its facts, closed to
 * start.
 *
 * @param title The band's label, which is also the button's name.
 * @param facts What the band shows when open.
 */
function Disclosure({
  title,
  facts,
}: {
  title: string;
  facts: UsAzLabeledValue[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <DisclosureSection>
      <DisclosureButton
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        {title}
        <Icon kind={IconSVG["DownChevron"]} size={10} aria-hidden="true" />
      </DisclosureButton>
      {isOpen && (
        <DisclosureBody>
          <Facts facts={facts} />
        </DisclosureBody>
      )}
    </DisclosureSection>
  );
}

/**
 * The resident info card, styled like the parole case profile's sidebar and
 * holding what the Time Comp prototype shows: the name and IDs under the
 * banner, the earliest release, the facts TCU checks before a recalculation,
 * and the release audit and further details folded away at the foot.
 *
 * @param resident The resident the card describes.
 */
export function ResidentSidebar({
  resident,
}: {
  resident: UsAzResidentDetail;
}) {
  const { earliestRelease, pending } = resident;
  const name = formatFullName(resident.fullName);

  const statusFacts: CardFact[] = [
    {
      label: "Custody · Internal risk",
      value: `${resident.custody} · risk level ${resident.internalRiskLevel}`,
    },
    {
      label: "Violator status",
      value: resident.violator?.text ?? "Not a violator",
      isEmphasized: resident.violator !== null,
    },
    { label: "Mandatory literacy", value: resident.literacy },
    {
      label: "Pending disciplinary",
      value: String(pending.disciplinary),
      isEmphasized: pending.disciplinary > 0,
    },
    {
      label: "Pending forfeitures",
      value: pending.forfeitures,
      isEmphasized: pending.forfeitures !== "None",
    },
    {
      label: "Pending restorations",
      value: pending.restorations,
      isEmphasized: pending.restorations !== "None",
    },
  ];

  return (
    <InfoCard>
      <BannerSlot>
        <SidebarBanner name={name} />
      </BannerSlot>
      <InfoCardBody>
        <SectionStack>
          <IdentityBlock>
            <PersonName>{name}</PersonName>
            <IdentityDetails>
              <IdentityDetail>ADC {resident.adcNumber}</IdentityDetail>
              <IdentityDetail>
                {resident.complex} · {resident.unit}
              </IdentityDetail>
            </IdentityDetails>
          </IdentityBlock>

          <FullWidthHr />

          <FactList>
            <Fact>
              <FactLabel>Earliest release</FactLabel>
              <EmphasizedFactValue>
                {formatReleaseType(earliestRelease)} ·{" "}
                {formatIsoDate(earliestRelease.date)}
              </EmphasizedFactValue>
              <FactCaption>
                {RELEASE_STATUS_LABELS[earliestRelease.status]}
              </FactCaption>
            </Fact>
          </FactList>

          <Hr />

          <Facts facts={statusFacts} />
        </SectionStack>
      </InfoCardBody>

      <Disclosure title="Release audit" facts={resident.releaseAudit} />
      <Disclosure title="Resident details" facts={resident.details} />
    </InfoCard>
  );
}
