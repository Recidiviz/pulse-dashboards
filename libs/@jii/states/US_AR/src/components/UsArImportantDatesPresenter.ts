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

import { makeAutoObservable } from "mobx";

import { ResidentFlags } from "~@jii/data";
import { State } from "~@jii/paths";
import { UsArResidentJiiData } from "~@jii/schemas";
import type { DateLabels, SentenceDatesData } from "~@jii/sentence-dates";
import {
  singleSentenceDateResourceSchema,
  UsArTFunction,
} from "~@jii/translation";

/**
 * Returns the path to a section of the Understanding Release Dates page. The
 * section ids are set on headings in the page copy (importantDates.moreInfo.body
 * and protectAct.moreInfo.body), so keep them in sync.
 */
function linkToDatesPageSection(sectionId: "goodTime" | "programming") {
  return `${State.Resident.$.UsArMoreInformation.ImportantDates.buildRelativePath({})}#${sectionId}`;
}

export type OverlayCopy = {
  id: string;
  // label for the link that opens the overlay
  openOverlayLabel: string;
  heading: string;
  body: string;
  // url and text for the link inside the overlay
  overlayLinkUrl: string;
  overlayLinkText?: string;
};

const US_AR_DATE_KEYS = {
  "Release Eligibility Date": "releaseEligibilityDate",
  "Transfer Eligibility Date": "transferEligibilityDate",
  "Parole Eligibility Date": "paroleEligibilityDate",
} as const satisfies Record<UsArResidentJiiData["eligibilityDateName"], string>;

export class UsArImportantDatesPresenter {
  constructor(
    private metadata: UsArResidentJiiData,
    private residentFlags: ResidentFlags,
    private t: UsArTFunction,
  ) {
    makeAutoObservable(this, undefined, { autoBind: true });
  }

  get sentenceDatesData(): SentenceDatesData {
    const { metadata } = this;
    return {
      dates: [
        {
          id: US_AR_DATE_KEYS[metadata.eligibilityDateName],
          date: metadata.eligibilityDate,
        },
        { id: "maximumReleaseDate", date: metadata.maximumReleaseDate },
      ],
    };
  }

  get dateLabels(): DateLabels {
    const { t, programUnitsText } = this;
    return this.sentenceDatesData.dates.map(({ id }) => {
      const { label, description } = singleSentenceDateResourceSchema.parse(
        t(($) => $.sentenceDates.dates[id], { returnObjects: true }),
      );
      return {
        id,
        label,
        description:
          programUnitsText && id !== "maximumReleaseDate"
            ? `${description} ${programUnitsText}`
            : description,
      };
    });
  }

  private get programUnitsText(): string | undefined {
    const { metadata, t } = this;
    return this.residentFlags.usArMaxCpus &&
      metadata.maxCpus && // hide if null or 0
      metadata.eligibilityDateName === "Release Eligibility Date"
      ? t(
          ($) =>
            $.importantDates.eligibilityDate.card["Release Eligibility Date"]
              .programUnitsRequired,
          { count: metadata.maxCpus },
        )
      : undefined;
  }

  get overlays(): OverlayCopy[] | undefined {
    const { metadata, t } = this;
    if (metadata.eligibilityDateName !== "Release Eligibility Date")
      return undefined;

    const programmingOverlay = t(
      ($) =>
        $.importantDates.eligibilityDate.card[metadata.eligibilityDateName]
          .programmingOverlay,
      { returnObjects: true },
    );

    return [
      {
        id: "goodTime",
        overlayLinkUrl: linkToDatesPageSection("goodTime"),
        openOverlayLabel: t(
          ($) => $.importantDates.eligibilityDate.card.goodTimeLink,
        ),
        ...t(
          ($) =>
            $.importantDates.eligibilityDate.card[metadata.eligibilityDateName]
              .goodTimeOverlay,
          { returnObjects: true },
        ),
      },
      {
        id: "programming",
        overlayLinkUrl: linkToDatesPageSection("programming"),
        openOverlayLabel: t(
          ($) => $.importantDates.eligibilityDate.card.programmingLink,
        ),
        ...programmingOverlay,
        body: this.programUnitsText
          ? `${this.programUnitsText}\n\n${programmingOverlay.body}`
          : programmingOverlay.body,
      },
    ];
  }
}
